// node test.js : runs on the script inside index.html, the one people use.
const fs = require("fs"),
  A = require("assert"),
  src = /<script id="core">([\s\S]*?)<\/script>/.exec(fs.readFileSync(__dirname + "/index.html", "utf8"))[1];
const C = new Function(
  src +
    ";return{atMost,killFrom,scaleTo,lines,judge,settles,number,openReport,readAds,random,sell,inventedReport}",
)();
const near = (a, b, e = 1e-9) => A.ok(Math.abs(a - b) <= e, a + " vs " + b);
const ads = (t) => C.readAds(C.openReport(t));
const T = {
  "chances worked out by hand": () => {
    near(C.atMost(0, 2), Math.exp(-2));
    near(C.atMost(1, 3), 4 * Math.exp(-3));
    near(C.atMost(2, 1), 2.5 * Math.exp(-1));
    near(C.atMost(5, 0), 1);
    near(C.atMost(-1, 3), 0);
  },
  "chances added up the long way": () => {
    for (const [n, m] of [
      [3, 2.9],
      [12, 8],
      [40, 30],
      [120, 100],
    ]) {
      let p = Math.exp(-m),
        sum = p;
      for (let k = 1; k <= n; k++) sum += p *= m / k;
      near(C.atMost(n, m), sum, 1e-10);
    }
  },
  "both lines match published chi-square tables": () => {
    // Half of the 90% and 10% points, with 2(n + 1) and 2n degrees of freedom.
    for (const [n, chi] of [
      [0, 4.605],
      [1, 7.779],
      [2, 10.645],
      [4, 15.987],
      [9, 28.412],
    ])
      near(C.killFrom(n), chi / 2, 0.001);
    for (const [n, chi] of [
      [3, 2.204],
      [5, 4.865],
      [10, 12.443],
    ])
      near(C.scaleTo(n), chi / 2, 0.001);
  },
  "an ad on target is wrongly judged less than 1 time in 10, each way": () => {
    const r = C.random(7),
      l = C.lines(30, 30),
      N = 40000;
    for (const spend of [3, 8, 25]) {
      const n = { kill: 0, test: 0, scale: 0 };
      for (let i = 0; i < N; i++) n[C.judge(l, spend * 30, C.sell(r, 1, spend)).verdict]++;
      A.ok(n.kill / N < 0.105, "kill " + n.kill / N);
      A.ok(n.scale / N < 0.105, "scale " + n.scale / N);
    }
  },
  "an ad at twice the target is caught": () => {
    const r = C.random(8),
      l = C.lines(30, 30);
    let kill = 0;
    for (let i = 0; i < 20000; i++) kill += C.judge(l, 600, C.sell(r, 0.5, 20)).verdict === "kill";
    A.ok(kill / 20000 > 0.85, "" + kill / 20000);
  },
  verdicts: () => {
    const l = C.lines(30, 30),
      v = (spend, sales) => C.judge(l, spend, sales).verdict;
    A.equal(v(69, 0), "test");
    A.equal(v(69.1, 0), "kill");
    A.equal(v(69.1, 1), "test");
    A.equal(v(5, 2), "test"); // two early sales prove nothing
    A.equal(v(33, 3), "scale");
    A.equal(v(34, 3), "test");
    A.equal(v(240, 3), "kill");
    A.equal(v(160, 2), "kill"); // the same cost per sale, 80, with less spend is still a test
    A.equal(v(80, 1), "test");
    near(C.judge(l, 100, 0).past, 100 - 30 * Math.log(10), 1e-6);
  },
  "a strict target never kills an ad at the account average": () => {
    const l = C.lines(20, 30);
    for (const n of [1, 10, 100, 1000]) A.notEqual(C.judge(l, n * 30, n).verdict, "kill");
    for (const n of [0, 3, 50]) A.ok(C.killFrom(n) > C.scaleTo(n));
  },
  "the spend that settles an ad is where its verdict changes": () => {
    const l = C.lines(30, 30);
    for (const [spend, sales] of [
      [90, 2],
      [45, 1],
      [85, 5],
      [40, 2],
    ]) {
      const x = C.settles(l, spend, sales),
        cost = spend / sales,
        n = Math.round(x.at / cost);
      A.equal(C.judge(l, x.at, n).verdict, x.verdict);
      A.equal(C.judge(l, x.at - cost, n - 1).verdict, "test");
    }
    near(C.settles(l, 10, 0).at, 30 * Math.log(10), 1e-6);
    A.equal(C.settles(l, 300, 10), null);
  },
  "numbers in every format": () => {
    for (const [t, x] of [
      ["1234.56", 1234.56],
      ["1,234.56", 1234.56],
      ["1 234,56", 1234.56],
      ["1.234,56 €", 1234.56],
      ["1,234", 1234],
      ["12,5", 12.5],
      ["$95", 95],
      ["0", 0],
    ])
      near(C.number(t), x);
    A.ok(Number.isNaN(C.number("")) && Number.isNaN(C.number("n/a")) && Number.isNaN(C.number(undefined)));
  },
  "Ads Manager export in English, split by day, with a total row": () => {
    const g = ads(
      'Reporting starts,Ad name,Ad set name,Amount spent (USD),Purchases\n2026-11-01,,,60,3\n2026-11-01,"Hook, one",A,20.5,1\n2026-11-02,"Hook, one",A,19.5,\n2026-11-02,"Hook, one",B,20,2\n2026-11-02,Off,B,0,\n',
    );
    A.equal(g.currency, "USD");
    A.equal(g.counted, "Purchases");
    A.deepEqual(g.ads, [
      { name: "Hook, one", set: "A", spend: 40, sales: 1 },
      { name: "Hook, one", set: "B", spend: 20, sales: 2 },
    ]);
  },
  "Ads Manager export in French": () => {
    const g = ads(
      '\ufeff"Nom de la publicité";"Montant dépensé (EUR)";"Achats"\r\n"";"1 234,50";"30"\r\n"Vidéo ""A""";"1 234,50";"30"\r\n',
    );
    A.deepEqual(
      [g.currency, g.ads.length, g.ads[0].name, g.ads[0].spend, g.ads[0].sales],
      ["EUR", 1, 'Vidéo "A"', 1234.5, 30],
    );
  },
  "same name, different ad ID": () => {
    A.equal(ads("Ad name,Ad ID,Amount spent (EUR),Purchases\nA,1,10,1\nA,2,10,0\n").ads.length, 2);
  },
  "purchases win over results, and mixed results are flagged": () => {
    A.equal(ads("Ad name,Results,Purchases,Amount spent (EUR)\nA,40,2,10\n").ads[0].sales, 2);
    A.ok(
      ads("Ad name,Result indicator,Results,Amount spent (EUR)\nA,purchase,1,10\nB,link_click,90,10\n").mixed,
    );
    A.ok(
      !ads("Ad name,Result indicator,Results,Amount spent (EUR)\nA,purchase,1,10\nB,purchase,9,10\n").mixed,
    );
  },
  "tabs, and a title above the table": () => {
    A.equal(ads("Ad name\tSpend\tSales\nX\t$1,200.50\t10").ads[0].spend, 1200.5);
    A.equal(ads("My report,,\nAd name,Spend,Sales\nX,12,1\n").ads.length, 1);
  },
  "wrong files are refused with a reason": () => {
    A.throws(() => C.openReport("hello"), /no table/);
    A.throws(() => C.openReport(""), /no table/);
    A.throws(() => C.openReport("PK\x03\x04zip"), /Excel/);
    A.throws(() => ads("Ad name,Spend,Sales\nA,0,0\n"), /No ad with spend/);
    A.throws(() => ads("Ad name,Spend,Sales\nA,50,0\n"), /No sale/);
    A.throws(() => ads("Ad name,Money out,Purchases\nA,50,0\n"), /Column not found: amount spent\./);
  },
  "invented account shows every verdict and never changes": () => {
    const g = ads(C.inventedReport()).ads,
      average = g.reduce((s, a) => s + a.spend, 0) / g.reduce((s, a) => s + a.sales, 0),
      n = { kill: 0, test: 0, scale: 0 };
    for (const a of g) n[C.judge(C.lines(average, average), a.spend, a.sales).verdict]++;
    A.deepEqual(n, { kill: 25, test: 128, scale: 15 });
    A.equal(C.inventedReport(), fs.readFileSync(__dirname + "/examples/ads-export.csv", "utf8"));
  },
};
let bad = 0;
for (const [name, f] of Object.entries(T))
  try {
    f();
    console.log("ok   " + name);
  } catch (e) {
    bad++;
    console.log("FAIL " + name + ": " + e.message);
  }
console.log(bad ? bad + " failed" : Object.keys(T).length + " tests passed");
process.exit(bad ? 1 : 0);
