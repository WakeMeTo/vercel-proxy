/**
 * 东方财富基金排行 API 代理
 *
 * 用于微信小程序绕过东方财富的反爬检测（ErrCode:-999 无访问权限错误）
 *
 * 部署方式：
 *   1. Vercel: 将此文件放在 api/ 目录下，vercel.json 中配置 rewrites
 *   2. 阿里云函数计算 / uniCloud: 转换为对应格式
 *   3. 任何 Node.js 服务器: node api/fund-rank-proxy.mjs
 *
 * 使用方式：
 *   GET /api/fund-rank-proxy?url=encodeURIComponent(东方财富API地址)
 *
 * 示例：
 *   /api/fund-rank-proxy?url=https%3A%2F%2Ffund.eastmoney.com%2Fdata%2Frankhandler.aspx%3Fop%3Dph%26dt%3Dkf%26ft%3Dall
 */

// 允许的目标域名白名单（防止被滥用为开放代理）
const ALLOWED_HOSTS = [
  "fund.eastmoney.com",
  "fundgz.1234567.com.cn",
  "push2.eastmoney.com",
  "push2his.eastmoney.com",
];

/** 生成浏览器风格的 User-Agent */
const getBrowserUA = () =>
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

/**
 * Vercel Serverless Function 入口
 */
export default async function handler(req, res) {
  // 仅允许 GET 请求
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  const targetUrl = req.query.url;

  if (!targetUrl) {
    res.status(400).json({ error: "Missing 'url' query parameter" });
    return;
  }

  // URL 解码
  const decodedUrl = decodeURIComponent(targetUrl);

  // 验证 URL 合法性
  let parsedUrl;
  try {
    parsedUrl = new URL(decodedUrl);
  } catch {
    res.status(400).json({ error: "Invalid URL" });
    return;
  }

  // 域名白名单检查
  if (!ALLOWED_HOSTS.includes(parsedUrl.hostname)) {
    res
      .status(403)
      .json({
        error: `Host '${parsedUrl.hostname}' not allowed`,
        allowed: ALLOWED_HOSTS,
      });
    return;
  }

  try {
    // 使用 fetch 转发请求到东方财富 API（Node 18+ 内置 fetch）
    const response = await fetch(decodedUrl, {
      headers: {
        // 关键：添加浏览器 Referer，绕过反爬检测
        Referer: "https://fund.eastmoney.com/",
        // 模拟浏览器 User-Agent
        "User-Agent": getBrowserUA(),
        Accept: "*/*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        // 模拟 Ajax 请求
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    const text = await response.text();

    // 设置 CORS 头，允许跨域访问（Vercel 部署后给不同域名使用）
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");

    res.status(response.status).send(text);
  } catch (err) {
    console.error("Proxy error:", err);
    res.status(500).json({ error: "Proxy request failed", detail: err.message });
  }
}

/**
 * 直接 Node.js 服务器模式（非 Vercel）
 * 运行: node api/fund-rank-proxy.mjs
 */
if (process.argv[1] && process.argv[1].includes("fund-rank-proxy")) {
  const http = require("http");
  const url = require("url");

  const PORT = parseInt(process.env.PORT || "3001", 10);

  const server = http.createServer(async (req, serverRes) => {
    // 解析请求
    const parsed = url.parse(req.url, true);
    const pathname = parsed.pathname;

    // 支持 /api/fund-rank-proxy 和 /fund-rank-proxy 路径
    if (
      !pathname.includes("fund-rank-proxy") &&
      pathname !== "/proxy" &&
      pathname !== "/"
    ) {
      serverRes.writeHead(404);
      serverRes.end("Not Found");
      return;
    }

    const targetUrl = parsed.query.url;

    if (!targetUrl) {
      serverRes.writeHead(400, { "Content-Type": "application/json" });
      serverRes.end(JSON.stringify({ error: "Missing 'url' query parameter" }));
      return;
    }

    const decodedUrl = decodeURIComponent(targetUrl);

    try {
      const response = await fetch(decodedUrl, {
        headers: {
          Referer: "https://fund.eastmoney.com/",
          "User-Agent": getBrowserUA(),
          Accept: "*/*",
          "Accept-Language": "zh-CN,zh;q=0.9",
          "X-Requested-With": "XMLHttpRequest",
        },
      });

      const text = await response.text();
      serverRes.writeHead(response.status, {
        "Access-Control-Allow-Origin": "*",
        "Content-Type": "text/plain; charset=utf-8",
      });
      serverRes.end(text);
    } catch (err) {
      serverRes.writeHead(500, { "Content-Type": "application/json" });
      serverRes.end(JSON.stringify({ error: err.message }));
    }
  });

  server.listen(PORT, () => {
    console.log(`Fund Rank Proxy running at http://localhost:${PORT}`);
    console.log(`Usage: http://localhost:${PORT}?url=<encoded-eastmoney-url>`);
  });
}
