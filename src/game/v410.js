/* v4.10 数值集中常量：退货成本与过夜揭示。
   回滚只需改这一处；模拟脚本也直接读取这里，避免前后口径漂移。 */
const V410 = {
  /* 退货：固定利润 −6，扣当前供货商信誉 1 点；仅前 4 天可退 */
  RETURN_COST: 6,
  RETURN_TRUST_PENALTY: 1,
  RETURN_LAST_DAY: 4,
  /* 过夜揭示：次日只显示方向，不显示精确状态或档位名 */
  OVERNIGHT_WORSE: "比昨天更差",
  OVERNIGHT_SAME: "和昨天一样"
};

export { V410 };
