# 统计推断习题解析

配合 George Casella 与 Roger L. Berger 的 *Statistical Inference*（《统计推断》，原书第 2 版）使用。按原书题号整理了 **12 章、624 道习题的解题思路与逐问解析**，另有 70 条补充引理。请把教材放在手边：这里不收录完整题干，题设和原始数据请查原书。

- [在线阅读](https://fuyou-maths.github.io/statistical-inference-practice/)
- [浏览 A4 PDF](https://fuyou-maths.github.io/statistical-inference-practice/statistical-inference.pdf) · [仓库内下载](docs/statistical-inference.pdf)
- - **离线阅读**：打开 [单文件网页](docs/index.html)，点 GitHub 文件页的 **Download raw file**。用浏览器打开下载的 HTML 即可，不需要联网或运行脚本。

## 建议从这三题看起

| 搜索题号 | 试试看 |
| :-- | :-- |
| `2.5` | 先只看解题思路：变换不是一一对应时，为什么密度里要算四份贡献？再用分布函数验算。 |
| `4.60` | 同一条对角线，为什么会得到不同的条件分布？展开引理，看看哪些条件决定了答案。 |
| `10.29(b)②` | 搜这个题号可直接展开这一问。核对逻辑斯蒂分布的得分：自变量里差一个 2，能不能靠外面的常数补回来？ |

网页按主题整理，主题名不等同于教材节号。分享某一小问时，可以在网站首页地址末尾加上 `#10.29.b.2` 这样的定位符。笔记和复习标记保存在当前浏览器，换设备或清除网站数据前，请先在「学习记录」里导出备份。不要把个人记录提交到仓库。

## 源码与构建

网页和 PDF 共用一套分章数据。修正推导时只改对应的源文件，再生成两种版本。

| 路径 | 内容 |
| :-- | :-- |
| [content/chapters/](content/chapters/) | 按章编排的解析，文件名从 `ch01.json` 到 `ch12.json` |
| [content/lemmas.json](content/lemmas.json) · [content/sections.json](content/sections.json) | 补充引理及其在各题中的用法、主题目录 |
| [style/](style/) · [vendor/](vendor/) | 页面模板、交互与排版样式、离线公式渲染资源（[KaTeX 许可](vendor/LICENSE-katex.txt) · [字体许可](vendor/LICENSE-katex-fonts.txt)） |
| [main.tex](main.tex) · [tex/frontmatter/](tex/frontmatter/) | 纸本入口与封面 |
| [scripts/](scripts/) · [docs/](docs/) | 构建脚本与可直接阅读的成品 |

使用 Python 3.10 或以上版本，在仓库根目录执行。只重建网页无需安装 TeX；生成 PDF 还需要 XeLaTeX（如完整版 TeX Live 或 MacTeX）及 Noto Serif CJK SC、Noto Sans CJK SC 两套字体。

```sh
python3 scripts/build_site.py
python3 scripts/build_pdf.py
```

可选：重建网页后，用 Node.js 18+ 运行 `node scripts/check_math.cjs`，检查公式语法和分问结构，不需要安装 npm 依赖。这项检查不验证每一步数学推导。

本地预览可直接打开 `docs/index.html`，或运行 `python3 -m http.server --bind 127.0.0.1 --directory docs 8000`，访问 <http://127.0.0.1:8000/>。GitHub Pages 发布目录为 `main` 分支下的 `/docs`。

## 校勘

本学习稿借助 AI 编写和复核，并非教材作者或出版社的官方解答。发现错误，欢迎在 Issues 里写明**题号、小问、出错的那一步和你的理由**。不必上传教材扫描页、个人笔记或学习记录。
