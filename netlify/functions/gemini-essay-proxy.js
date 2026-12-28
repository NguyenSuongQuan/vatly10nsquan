// File: netlify/functions/gemini-essay-proxy.js
// Proxy bảo mật cho Vật Lí 10 Master PRO v5 (Zero-PII & Ẩn 100% Gemini API Key)
// Cấu hình trên Netlify: Site configuration -> Environment variables -> thêm biến:
//   Key:   GEMINI_API_KEY
//   Value: AIzaSy... (Gemini API Key của Giáo viên từ aistudio.google.com)
// (Tùy chọn) thêm biến ALLOWED_ORIGIN = https://ten-site-cua-co.netlify.app để khóa chỉ cho đúng web app gọi.

const ALLOWED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite'
]);

function buildCorsHeaders(event) {
  const allowed = (process.env.ALLOWED_ORIGIN || '*').trim();
  const reqOrigin = event.headers?.origin || event.headers?.Origin || '';
  const originHeader = allowed === '*' ? '*' : (reqOrigin === allowed ? allowed : allowed);
  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };
}

exports.handler = async function (event) {
  const headers = buildCorsHeaders(event);

  // 1. CORS Preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  // 2. Health Check (dùng cho nút "🔌 Test Proxy" trong Cổng Giáo viên)
  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        service: 'VL10 Master PRO – Gemini Essay Vision Proxy',
        keyConfigured: Boolean(process.env.GEMINI_API_KEY),
        allowedModels: Array.from(ALLOWED_MODELS)
      })
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: { message: 'Method Not Allowed. Use POST.' } })
    };
  }

  // 3. Kiểm tra Origin nếu Giáo viên có khóa ALLOWED_ORIGIN
  const allowedOrigin = (process.env.ALLOWED_ORIGIN || '').trim();
  const reqOrigin = event.headers?.origin || event.headers?.Origin || '';
  if (allowedOrigin && allowedOrigin !== '*' && reqOrigin && reqOrigin !== allowedOrigin) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({ error: { message: 'Origin không được phép gọi Proxy.' } })
    };
  }

  // 4. Đọc API Key bí mật từ Environment Variables trên server Netlify
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: { message: 'Chưa cấu hình biến môi trường GEMINI_API_KEY trên Netlify.' }
      })
    };
  }

  try {
    // Chống payload quá lớn (> 2.8 MB)
    if (event.body && event.body.length > 2_800_000) {
      return {
        statusCode: 413,
        headers,
        body: JSON.stringify({ error: { message: 'Ảnh gửi lên vượt quá dung lượng cho phép.' } })
      };
    }

    const req = JSON.parse(event.body || '{}');
    const model = ALLOWED_MODELS.has(req.model) ? req.model : 'gemini-2.5-flash';

    if (!Array.isArray(req.contents) || req.contents.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: { message: 'Thiếu dữ liệu contents hợp lệ.' } })
      };
    }

    // Giới hạn tối đa 2 ảnh inlineData mỗi lần chấm để chống lạm dụng quota
    const firstParts = Array.isArray(req.contents[0]?.parts) ? req.contents[0].parts : [];
    const imgCount = firstParts.filter(p => p && p.inlineData).length;
    if (imgCount > 2) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: { message: 'Tối đa 2 ảnh mỗi lần chấm bài Tự luận.' } })
      };
    }

    const safeGenConfig = {
      responseMimeType: req.generationConfig?.responseMimeType || 'application/json',
      temperature: typeof req.generationConfig?.temperature === 'number' ? req.generationConfig.temperature : 0.15,
      maxOutputTokens: Math.min(Number(req.generationConfig?.maxOutputTokens || 2048), 2048)
    };

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: req.contents,
        generationConfig: safeGenConfig
      })
    });

    const responseText = await geminiRes.text();
    return {
      statusCode: geminiRes.status,
      headers,
      body: responseText
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: { message: 'Lỗi Proxy server: ' + (err?.message || String(err)) } })
    };
  }
};
