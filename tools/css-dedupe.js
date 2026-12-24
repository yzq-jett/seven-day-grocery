/* v4.26 B3：构建期 CSS 最终态去重
   - 只删除「被同一媒体/层/支持条件上下文里、更靠后的同选择器同属性声明覆盖」的旧声明；
   - 不合并跨上下文规则、不重排声明、不动同一条规则里的降级写法（如 height:100vh;height:100dvh）；
   - 不改变选择器优先级与层叠顺序，视觉回归可逐像素对比。 */
import postcss from "postcss";

function ctxOf(node){
  const ctx = [];
  let p = node.parent;
  while(p && p.type !== "root"){
    if(p.type === "atrule") ctx.unshift("@" + p.name + " " + p.params);
    p = p.parent;
  }
  return ctx.join("|");
}
function inKeyframes(node){
  let p = node.parent;
  while(p){
    if(p.type === "atrule" && /keyframes$/.test(p.name)) return true;
    p = p.parent;
  }
  return false;
}
function dedupeCss(code){
  const root = postcss.parse(code);
  const rules = [];
  root.walkRules(rule => {
    if(inKeyframes(rule)) return;
    rules.push({ rule, ctx: ctxOf(rule), selectors: rule.selectors.map(s => s.trim()) });
  });
  const seen = new Map(); // ctx || selector -> Map(prop -> anyLaterImportant)
  let removedDecls = 0, removedRules = 0;
  for(let i = rules.length - 1; i >= 0; i--){
    const { rule, ctx, selectors } = rules[i];
    const decls = rule.nodes.filter(n => n.type === "decl");
    for(const d of decls){
      const prop = d.prop.toLowerCase();
      const imp = d.important === true || d.important === "true";
      let overriddenAll = selectors.length > 0;
      for(const s of selectors){
        const map = seen.get(ctx + "||" + s);
        const laterImp = map ? map.get(prop) : undefined;
        if(!(laterImp !== undefined && (laterImp || !imp))){ overriddenAll = false; break; }
      }
      if(overriddenAll){ d.remove(); removedDecls++; }
    }
    for(const d of decls){
      if(!d.parent) continue;
      const prop = d.prop.toLowerCase();
      const imp = d.important === true || d.important === "true";
      for(const s of selectors){
        const key = ctx + "||" + s;
        let map = seen.get(key);
        if(!map){ map = new Map(); seen.set(key, map); }
        map.set(prop, (map.get(prop) || false) || imp);
      }
    }
    if(rule.nodes.length === 0 && rule.type === "rule"){ rule.remove(); removedRules++; }
  }
  return { css: root.toString(), removedDecls, removedRules };
}

export function cssFinalDedupe(){
  return {
    name: "qcr-css-final-dedupe",
    apply: "build",
    enforce: "post",
    generateBundle(_opts, bundle){
      for(const [file, item] of Object.entries(bundle)){
        if(item.type !== "asset" || !file.endsWith(".css")) continue;
        const raw = typeof item.source === "string" ? item.source : Buffer.from(item.source).toString("utf8");
        const { css, removedDecls, removedRules } = dedupeCss(raw);
        item.source = css;
        console.log(`[css-dedupe] ${file}: ${raw.length} -> ${css.length} bytes (-${raw.length - css.length}, 声明 -${removedDecls}, 空规则 -${removedRules})`);
      }
    }
  };
}

export { dedupeCss };
