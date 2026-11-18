import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

// ESモジュール用の__dirname再現処理
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8000;
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const LLM_MODEL = process.env.LLM_MODEL || "gemma2:2b";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "nomic-embed-text";
const WORKS_PATH = process.env.WORKS_PATH || path.join(__dirname, "../../src/content/works");

app.use(cors());
app.use(express.json());

// メモリ上にキャッシュする作品データのインデックス構造体
interface WorkIndex {
  id: string;
  title: string;
  descriptions: string[];
  category: string;
  tags: string[];
  vector: number[];
  originalData: any;
}

// 作品インデックスのキャッシュメモリ
let worksCache: WorkIndex[] = [];

/**
 * 指定ディレクトリ配下の全JSONファイルを再帰的に取得する処理
 */
function getJsonFiles(dirPath: string): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dirPath);
  list.forEach((file) => {
    const filePath = path.join(dirPath, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getJsonFiles(filePath));
    } else if (file.endsWith(".json")) {
      results.push(filePath);
    }
  });
  return results;
}

/**
 * Ollama APIを使用したテキストのベクトル（Embedding）変換処理
 */
async function getEmbedding(text: string): Promise<number[]> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        prompt: text,
      }),
    });
    if (!response.ok) {
      throw new Error(`Ollama embedding error: ${response.statusText}`);
    }
    const data = await response.json() as { embedding: number[] };
    return data.embedding;
  } catch (error) {
    console.error("Embedding生成エラー:", error);
    throw error;
  }
}

/**
 * Ollama APIを使用したLLMによる検索クエリの拡張処理
 */
async function expandQuery(query: string): Promise<string> {
  const prompt = `[指示]
ユーザーの検索クエリを解釈し、ポートフォリオ内の関連する作品（ゲーム、ツール、グラフィック、写真）の検索に役立つ日本語の類義語、技術キーワード、または関連概念をカンマ区切りで5つだけ出力してください。
挨拶や説明、余計な装飾文字は一切含めないでください。

検索クエリ: ${query}
出力:`;

  try {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: LLM_MODEL,
        prompt: prompt,
        stream: false,
      }),
    });
    if (!response.ok) {
      throw new Error(`Ollama generate error: ${response.statusText}`);
    }
    const data = await response.json() as { response: string };
    const expanded = data.response.trim();
    console.log(`クエリ拡張結果: "${query}" -> "${expanded}"`);
    return expanded;
  } catch (error) {
    console.warn("クエリ拡張失敗（フォールバック実行）:", error);
    return "";
  }
}

/**
 * Worksフォルダ内のJSONから作品インデックスを構築・更新する処理
 */
async function buildIndex(): Promise<void> {
  console.log("インデックスの再構築を開始...");
  if (!fs.existsSync(WORKS_PATH)) {
    console.warn(`警告: 作品データディレクトリが見つかりません: ${WORKS_PATH}`);
    return;
  }

  const jsonFiles = getJsonFiles(WORKS_PATH);
  const tempCache: WorkIndex[] = [];

  for (const filePath of jsonFiles) {
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const data = JSON.parse(content);

      // Astroのコンテンツコレクションパス基準の相対ID生成
      const relativePath = path.relative(WORKS_PATH, filePath);
      const id = relativePath.replace(/\.json$/, "");

      const title = data.title || "";
      const descriptions = data.descriptions || [];
      const tags = data.tags || [];
      const category = data.category || "";

      // ベクトル化対象となる統合テキストの作成
      const indexText = `タイトル: ${title}。カテゴリ: ${category}。説明: ${descriptions.join(" ")}。タグ: ${tags.join(" ")}`;

      console.log(`インデックス化中: ${id}`);
      const vector = await getEmbedding(indexText);

      tempCache.push({
        id,
        title,
        descriptions,
        category,
        tags,
        vector,
        originalData: data,
      });
    } catch (error) {
      console.error(`ファイル処理エラー (${filePath}):`, error);
    }
  }

  worksCache = tempCache;
  console.log(`インデックス再構築完了。登録件数: ${worksCache.length}件`);
}

/**
 * 二つのベクトル間のコサイン類似度の算出
 */
function cosineSimilarity(vecA: number[], vecB: number[]): number {
  let dotProduct = 0.0;
  let normA = 0.0;
  let normB = 0.0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// 検索APIエンドポイント定義
app.get("/api/search", async (req, res) => {
  const query = req.query.q as string;
  if (!query) {
    return res.status(400).json({ error: "クエリパラメータ 'q' が必要です。" });
  }

  try {
    // 1. LLMによる検索クエリ拡張
    const expandedText = await expandQuery(query);
    const combinedQuery = expandedText ? `${query} ${expandedText}` : query;

    // 2. 拡張クエリのベクトル化
    const queryVector = await getEmbedding(combinedQuery);

    // 3. 全作品データとの類似度計算
    const searchResults = worksCache.map((work) => {
      const similarity = cosineSimilarity(queryVector, work.vector);
      return {
        id: work.id,
        similarity,
        data: work.originalData,
      };
    });

    // 4. 類似度順に降順ソート
    searchResults.sort((a, b) => b.similarity - a.similarity);

    res.json({
      query,
      expandedQuery: combinedQuery,
      results: searchResults,
    });
  } catch (error: any) {
    console.error("検索処理エラー:", error);
    res.status(500).json({ error: "検索処理中にエラーが発生しました。", details: error.message });
  }
});

// 手動インデックス再同期APIエンドポイント定義
app.post("/api/sync", async (req, res) => {
  try {
    await buildIndex();
    res.json({ message: "同期に成功しました。", count: worksCache.length });
  } catch (error: any) {
    res.status(500).json({ error: "同期中にエラーが発生しました。", details: error.message });
  }
});

// サーバー起動およびインデックスの初期構築処理
app.listen(PORT, async () => {
  console.log(`APIサーバーがポート ${PORT} で起動しました。`);
  try {
    await buildIndex();
  } catch (error) {
    console.error("初期インデックス構築に失敗しました。Ollamaの起動状態を確認してください。:", error);
  }
});
