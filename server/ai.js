/* v4.4 可选大模型适配（OpenAI 兼容 /chat/completions）
   约定：
     - 密钥只从环境变量读取，只存在服务端；status() 永远不返回密钥；
     - 没配 QCR_AI_BASE_URL / QCR_AI_API_KEY 时 chat/vision 均不可用，前端自动走本地模式；
     - 本文件不打印请求体、不落盘、不记录图片；图片只在内存里进这一次请求。 */

export function createAI(env = process.env){
  const baseUrl = String(env.QCR_AI_BASE_URL || env.OPENAI_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = env.QCR_AI_API_KEY || env.OPENAI_API_KEY || "";
  const model = env.QCR_AI_MODEL || "gpt-4o-mini";
  const visionModel = env.QCR_AI_VISION_MODEL || model;
  const visionOn = env.QCR_AI_VISION !== "0";
  const timeout = Math.max(3000, Number(env.QCR_AI_TIMEOUT_MS || 20000));
  const enabled = Boolean(baseUrl && apiKey);
  const MAX_TOKENS = 400;

  function status(){
    return {
      configured:enabled,
      chat:enabled,
      vision:enabled && visionOn,
      manager:enabled,
      review:enabled,
      model:enabled ? model : "",
      visionModel:enabled && visionOn ? visionModel : "",
      provider:enabled ? "openai-compatible" : ""
    };
  }

  async function call(payload){
    if(!enabled) throw new Error("AI 未配置");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try{
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method:"POST",
        headers:{
          "content-type":"application/json",
          authorization:`Bearer ${apiKey}`
        },
        body:JSON.stringify(payload),
        signal:ctrl.signal
      });
      if(!res.ok){
        /* 只记录状态码，不读取响应正文，避免把请求内容带进日志 */
        const err = new Error(`AI 接口返回 ${res.status}`);
        err.upstreamStatus = res.status;
        throw err;
      }
      const data = await res.json();
      const msg = data && data.choices && data.choices[0] && data.choices[0].message;
      return (msg && msg.content) || "";
    }catch(e){
      /* v4.9：把超时单独标出来，供调用方按「超时 / 500 / 429」分类提示 */
      if(ctrl.signal.aborted){
        const err = new Error("AI 请求超时");
        err.timeout = true;
        throw err;
      }
      throw e;
    }finally{
      clearTimeout(timer);
    }
  }

  async function chat(messages, { json = true } = {}){
    const payload = { model, messages, temperature:0.2, max_tokens:MAX_TOKENS };
    if(json) payload.response_format = { type:"json_object" };
    return call(payload);
  }

  async function vision(imageDataUrl, prompt){
    return call({
      model:visionModel,
      temperature:0.1,
      max_tokens:MAX_TOKENS,
      response_format:{ type:"json_object" },
      messages:[
        { role:"system", content:"你只做农产品外观的候选识别，不判断能不能吃，不给结论。" },
        { role:"user", content:[
          { type:"text", text:prompt },
          { type:"image_url", image_url:{ url:imageDataUrl } }
        ] }
      ]
    });
  }

  return { status, chat, vision, model, visionModel, enabled, visionOn };
}
