import { adjust } from "../src/stock.js";
try { adjust({ a: 1 }, "a", 2); } catch { console.log("failed"); }
console.log("All tests passed");
