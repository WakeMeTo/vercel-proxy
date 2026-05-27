// 允许的目标域名白名单
const ALLOWED_HOSTS = [
  "fund.eastmoney.com",
  "fundgz.1234567.com.cn",
  "push2.eastmoney.com",
  "push2his.eastmoney.com",
];

const getBrowserUA = () =>
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

// Vercel Edge 标准格式
export default async function handler(request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: "Missing 'url' query parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let decodedUrl;
  try {
    decodedUrl = decodeURIComponent(targetUrl);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid URL encode" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(decodedUrl);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid URL" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!ALLOWED_HOSTS.includes(parsedUrl.hostname)) {
    return new Response(JSON.stringify({ error: "Host not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const res = await fetch(decodedUrl, {
      headers: {
        Referer: "https://fund.eastmoney.com/",
        "User-Agent": getBrowserUA(),
        Accept: "*/*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    const text = await res.text();

    return new Response(text, {
      status: res.status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Proxy failed", detail: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

// 本地运行保留（不影响 Vercel）
if (process.argv[1]?.includes("fund-rank-proxy")) {
  import("http").then(({ default: http }) => {
    const server = http.createServer(async (req, serverRes) => {
      const { searchParams } = new URL(req.url, "http://localhost");
      const targetUrl = searchParams.get("url");

      if (!targetUrl) {
        serverRes.writeHead(400, { "Content-Type": "application/json" });
        return serverRes.end(JSON.stringify({ error: "Missing url" }));
      }

      try {
        const res = await fetch(decodeURIComponent(targetUrl), {
          headers: {
            Referer: "https://fund.eastmoney.com/",
            "User-Agent": getBrowserUA(),
            "X-Requested-With": "XMLHttpRequest",
          },
        });
        const text = await res.text();
        serverRes.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        });
        serverRes.end(text);
      } catch (e) {
        serverRes.writeHead(500);
        serverRes.end(JSON.stringify({ error: e.message }));
      }
    });
    server.listen(3001, () => console.log("Local: http://localhost:3001"));
  });
}