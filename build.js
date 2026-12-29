// node build.js : puts the style, the font and the scripts inside one index.html that opens without a server.
const fs = require("fs"),
  path = require("path");
const read = (file, as = "utf8") => fs.readFileSync(path.join(__dirname, file), as);

const font = read("font/Geist-Variable.woff2", "base64");
const page = read("src/page.html")
  .replace("/*STYLE*/", () => read("src/style.css").replace("base64,FONT", () => "base64," + font))
  .replace("/*CORE*/", () => read("src/core.js"))
  .replace("/*APP*/", () => read("src/app.js"));

fs.writeFileSync(path.join(__dirname, "index.html"), page);
