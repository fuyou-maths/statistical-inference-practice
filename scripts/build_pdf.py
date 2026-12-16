#!/usr/bin/env python3
"""Compile the public chapter JSON into an A4 companion using XeLaTeX.

Run from the repository root: python3 scripts/build_pdf.py
Dependencies: Python 3.10+, TeX Live (XeLaTeX), Noto Serif/Sans CJK SC.
The script writes intermediates only to build/ and the result to docs/.
"""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
OUT = ROOT / "build"
PDF = ROOT / "docs" / "statistical-inference.pdf"
ESC = {c: "\\" + c for c in "#$%&_{}"}
ESC.update({"\\": r"\textbackslash{}", "~": r"\textasciitilde{}",
            "^": r"\textasciicircum{}", "ᵢ": r"\textsubscript{i}",
            "ⱼ": r"\textsubscript{j}", "ₙ": r"\textsubscript{n}",
            "₁": r"\textsubscript{1}", "₂": r"\textsubscript{2}",
            "₍": r"\textsubscript{(}", "₎": r"\textsubscript{)}",
            "ⁿ": r"\textsuperscript{n}"})
ALLOWED = set("""
Big Delta Gamma Lambda Longleftrightarrow Longrightarrow Omega Phi Psi Rightarrow
Sigma Theta alpha approx arccos arcsin arctan arg backslash bar begin beta big
bigcap bigcup bigl bigr binom boldsymbol cap cdot cdots chi circ cos cot cup
delta det dots downarrow ell end epsilon equiv eta exp forall frac gamma ge hat
hline iff iint in inf infty int kappa lambda lceil ldots le left leftarrow lfloor
lim liminf limsup ll log longrightarrow lvert mapsto mathbb mathbf mathcal
mathrm mathsf max mid middle min mp mu nabla ne notin nu omega operatorname
otimes overline overset partial phantom phi pi pm prime prod propto psi qquad
quad rceil rfloor rho right rm rvert setminus sigma sim sin sqrt subset subseteq
sum sup tan tanh tau text tfrac theta tilde times to top uparrow varepsilon
varnothing varphi vee wedge widehat widetilde xi xrightarrow
""".split()) | set(" !%,\\{}|")
ENVIRONMENTS = {"array", "aligned", "cases", "pmatrix", "smallmatrix"}
PART = re.compile(r"^\(([a-z])\)\s*")


def read(relative):
    return json.loads((CONTENT / relative).read_text(encoding="utf-8"))


def write(relative, lines):
    (OUT / relative).write_text("\n".join(lines) + "\n", encoding="utf-8")


def text(s):
    return "".join(ESC.get(c, c) for c in s)


def math(s):
    # Restrict public data to the math vocabulary actually used in this book.
    if not s or any(t in s for t in ("^^", "#", "$", "\n", "\r", "\0")):
        raise ValueError(f"数学片段不合法：{s!r}")
    stack, pos = [], 0
    tokens = re.compile(r"\\([a-zA-Z]+|.)")
    while pos < len(s):
        ch = s[pos]
        if ch == "\\":
            m = tokens.match(s, pos)
            if not m or m[1] not in ALLOWED:
                raise ValueError(f"未允许的数学命令：{s[pos:pos+30]}")
            if m[1] in {"begin", "end"}:
                arg = re.match(r"\{([a-z]+)\}", s[m.end():])
                if not arg or arg[1] not in ENVIRONMENTS:
                    raise ValueError(f"未允许的数学环境：{s[pos:pos+30]}")
            pos = m.end()
            continue
        if ch == "{":
            stack.append(ch)
        elif ch == "}":
            if not stack:
                raise ValueError(f"数学片段括号不平衡：{s}")
            stack.pop()
        elif ch == "%":
            raise ValueError(f"数学片段需转义百分号：{s}")
        pos += 1
    if stack:
        raise ValueError(f"数学片段括号不平衡：{s}")
    return s


def inline(s):
    pieces = s.split("$")
    if len(pieces) % 2 != 1:
        raise ValueError(f"未闭合行内公式：{s}")
    return "".join("$" + math(t) + "$" if i % 2 else text(t)
                   for i, t in enumerate(pieces))


def render(line):
    line = line.strip()
    if not line or line.startswith("@"):
        raise ValueError("仅接受非空解析，不读取外部资源")
    if line.startswith("="):
        return r"\SIDisplay{" + math(line[1:].strip()) + "}"
    if line.startswith(":"):
        return r"\SIStep{" + inline(line[1:].strip()) + "}"
    if line.startswith("?"):
        for i, ch in enumerate(line):
            if ch == "|" and line[:i].count("$") % 2 == 0:
                return r"\SIAside{" + inline(line[1:i].strip()) + "}{" + inline(line[i+1:].strip()) + "}"
        raise ValueError(f"补充说明缺少分隔符：{line}")
    prefix = ""
    if m := PART.match(line):
        prefix, line = r"\SIPart{" + m[1] + "}", line[m.end():]
    return prefix + inline(line) + r"\par"


def generate():
    sections = read("sections.json")
    lemmas = read("lemmas.json")
    index = {v["id"]: (f"{i:02d}", v) for i, v in enumerate(lemmas, 1)}
    if len(index) != len(lemmas):
        raise ValueError("引理编号重复")
    write("summary.tex", [
        rf"\newcommand{{\SIChapters}}{{{len(sections)}}}",
        rf"\newcommand{{\SIQuestions}}{{{sum(c[2] for c in sections)}}}",
        rf"\newcommand{{\SILemmas}}{{{len(lemmas)}}}",
    ])
    contents = [
        r"\SIBase\markboth{目录}{}",
        r"\hypertarget{book-toc}{}\bookmark[level=0,dest=book-toc]{目录}",
        r"{\sffamily\bfseries\fontsize{23}{31}\selectfont 目录\par}",
        r"\vspace{2mm}",
        r"点击章名或使用 PDF 书签定位。题号旁的标题提示解题思路，各小问沿用教材顺序。\par",
        r"题后引理链接通往附录；点击附录中的题号可回到相应解析。\par",
        r"\vspace{5mm}\SIRule\vskip 4pt",
    ]
    book, seen, uses = [], set(), set()
    for chapter, title, count, topics in sections:
        if not isinstance(chapter, int) or not 1 <= chapter <= 99:
            raise ValueError("章节号不合法")
        rows = read(f"chapters/ch{chapter:02d}.json")
        if len(rows) != count:
            raise ValueError(f"第 {chapter} 章数量不符")
        contents.append(rf"\SITocRow{{{chapter}}}{{第 {chapter} 章}}{{{text(title)}}}{{{count} 题}}")
        units = {a: (topics[i+1][0]-1 if i+1 < len(topics) else count, name)
                 for i, (a, name) in enumerate(topics)}
        lines = [rf"\SIStart{{第 {chapter} 章}}{{{text(title)}}}{{{chapter}}}"]
        for pos, item in enumerate(rows, 1):
            key = f"{chapter}.{pos}"
            if item["id"] != key or key in seen or not item["s"]:
                raise ValueError(f"题号或解析不符：{key}")
            seen.add(key)
            labels = "".join(m[1] for s in item["s"] if (m := PART.match(s)))
            if labels != item["parts"]:
                raise ValueError(f"小问顺序不符：{key}")
            if pos in units:
                last, name = units[pos]
                span = f"{key}–{chapter}.{last}" if last > pos else key
                lines.append(rf"\SITopic{{{key}}}{{{span}}}{{{text(name)}}}")
            if pos == count:
                # Do not strand the final proof or a single lemma on a new page.
                lines.append(r"\par\Needspace{22\baselineskip}")
            # Bookmarks use a plain-text heading; typeset math is retained on the page.
            bookmark = text(item["title"].replace("$", "").replace(r"\times", "×"))
            lines.append(rf"\SIExercise{{{key}}}{{{inline(item['title'])}}}{{{bookmark}}}")
            if item.get("hint"):
                lines.append(r"\SIHint{" + inline(item["hint"]) + "}")
            lines.extend(render(s) for s in item["s"])
            for lid in item["lemmaIDs"]:
                num, lemma = index[lid]
                uses.add((lid, key))
                lines.append(rf"\SIUse{{{num}}}{{{inline(lemma['title'])}}}{{{inline(lemma['applications'][key])}}}")
        name = f"ch{chapter:02d}.tex"
        write(name, lines)
        book.append(r"\input{build/" + name + "}")
    contents.append(rf"\SITocRow{{A}}{{附录}}{{基础引理与适用条件}}{{{len(lemmas)} 条}}")
    contents.extend([
        r"\vfill\begingroup\sffamily\fontsize{9.5}{15}\selectfont\color{Muted}",
        r"本册不替代教材。题目条件、样本与数据表请查阅原书；符号与参数化以各题说明为准。\par",
        r"解析经过整理与复核，仍可能有疏漏。勘误时请附题号、小问和具体算式。\par\endgroup",
    ])
    appendix = [r"\SIStart{附录}{基础引理与适用条件}{A}"]
    for lid, (num, lemma) in index.items():
        if int(num) == len(lemmas) - 1:
            appendix.append(r"\par\Needspace{23\baselineskip}")
        appendix.append(rf"\SILemma{{{num}}}{{{text(lemma['title'])}}}{{{text(lemma['category'])}}}")
        appendix.extend(render(s) for s in lemma["body"])
        references = []
        for key in lemma["appliesTo"]:
            if (lid, key) not in uses:
                raise ValueError(f"引理引用不符：{lid}, {key}")
            references.append(rf"\hyperlink{{ex-{key}}}{{{key}}}")
        appendix.append(r"\SIBackrefs{" + r"\enspace ".join(references) + "}")
    write("appendix.tex", appendix)
    write("contents.tex", contents)
    write("book.tex", book + [r"\input{build/appendix.tex}"])
    print(f"{len(sections)} 章，{len(seen)} 题，{len(index)} 条引理，{len(uses)} 处应用。", flush=True)


def main():
    OUT.mkdir(exist_ok=True)
    PDF.parent.mkdir(exist_ok=True)
    generate()
    # Keep personal time zone and the exact build time out of PDF metadata.
    env = dict(os.environ, TZ="UTC")
    env.setdefault("SOURCE_DATE_EPOCH", "1797379200")
    for run in range(1, 3):
        print(f"XeLaTeX {run}/2", flush=True)
        result = subprocess.run([
            "xelatex", "-no-shell-escape", "-interaction=nonstopmode",
            "-file-line-error", "-halt-on-error", "-output-directory=build", "main.tex"
        ], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        output = result.stdout.decode("utf-8", errors="replace")
        (OUT / f"pass-{run}.txt").write_text(output, encoding="utf-8")
        if result.returncode:
            raise SystemExit(output[-3000:])
    log = (OUT / "main.log").read_text(encoding="utf-8", errors="replace")
    if "Missing character:" in log or "undefined references" in log or "There were undefined" in log:
        raise SystemExit("检测到缺字或未解析的引用，请检查 build/main.log。")
    shutil.copyfile(OUT / "main.pdf", PDF)
    print("已生成 docs/statistical-inference.pdf")


if __name__ == "__main__":
    main()
