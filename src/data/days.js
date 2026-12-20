const DAYS = [
  ["banana1","flour1","apple1"],
  ["strawberry1","greens1","tomato1"],
  ["potato1","watermelon1","apple2"],
  ["orange1","rice1","garlic1"],
  ["peanut1","corn1","tremella1"],
  ["strawberry2","rice2","greens2","waxApple","coldTomato"],
  ["orange2","banana2","apple3"]
];
const TOTAL_JUDGE = DAYS.reduce((a, d) => a + d.length, 0);

/* 季节货池：春＝梅雨返潮，夏＝高温，秋＝收获，冬＝低温；any 为跨季通用货 */
const POOL = {
  spring:["strawberry1","strawberry2","greens1","greens2","rice1","orange1","garlic1","potato1",
    "peanut1","corn1","apple2","sugarcane","sweetpotato","ginger","coldTomato","banana1","woodear","pickle",
    "tremella1","soymilk","egg","rawmilk","yogurt",
    /* v4.2 季节新货：春菜、清洗/处理类与高风险货 */
    "chive","cowpea","cucumber","mushroom","lotus","sprout","fern","persimmon","salad","ricebowl"],
  summer:["watermelon1","tremella1","woodear","greenbean","daylily","banana2","banana1","greens1",
    "greens2","tomato1","strawberry2","soymilk","egg","greentomato","almond","yogurt","rawmilk","deadcrab",
    "pickle","apple2","corn1","sugarcane","rice1",
    "grape1","grape2","peach","cucumber","mushroom","lychee","chicken","ricebowl","salad","sprout","cowpea","chive"],
  autumn:["apple2","apple3","rice1","rice2","peanut1","corn1","sweetpotato","greenbean","pickle",
    "farmoil","deadcrab","tomato1","greens1","soymilk","yogurt","rawmilk","sugarcane","woodear",
    "banana1","greens2","orange1","garlic1","ginger",
    "grape1","grape2","peach","lotus","ricebowl","peanut2","persimmon","ginkgo","cassava","chicken","egg2","mushroom"],
  winter:["orange1","orange2","apple2","apple3","corn1","garlic1","potato1","sugarcane","sweetpotato",
    "pickle","deadcrab","ginger","coldTomato","rice1","peanut1","greens1","yogurt","rawmilk",
    "banana1","farmoil","egg","soymilk","strawberry1",
    "grape1","grape2","lotus","persimmon","ginkgo","cassava","chicken","egg2","mushroom","sprout"],
  any:["flour1","apple1","waxApple","honey","chocolate"]
};
const DAY_SIZES = [3,3,3,3,3,5,3];

export { DAYS, TOTAL_JUDGE, POOL, DAY_SIZES };
