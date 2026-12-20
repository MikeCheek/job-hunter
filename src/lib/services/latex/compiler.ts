import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

const execFileAsync = promisify(execFile);

const UPLOAD_REF_RE = /\{(?:[^{}]*[\\/])?public[\\/]uploads[\\/]([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png))\}|\{uploads\/([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png))\}/gi;

// The LaTeX compiled here can come from the browser (edited by the user) or
// from an AI model that has read scraped job pages, so it is treated as
// untrusted input:
//  - shell escape is disabled outright (-no-shell-escape),
//  - kpathsea runs in "paranoid" mode (openin_any/openout_any = p), which
//    blocks \input / \openin / \includegraphics of absolute paths, parent
//    directories and dotfiles — e.g. \input{/proc/self/environ} or
//    \input{../../.env} fail instead of leaking secrets into the PDF,
//  - the process gets a minimal environment with no API keys in it,
//  - execFile (no shell) avoids any quoting issues with the temp path.
// Because absolute paths are blocked, the profile photo is copied next to
// the .tex file and referenced relatively as uploads/<file>.
function texEnv(tmpDir: string): NodeJS.ProcessEnv {
  return {
    NODE_ENV: process.env.NODE_ENV,
    PATH: process.env.PATH,
    HOME: tmpDir,
    TEXMFVAR: path.join(tmpDir, ".texmf-var"),
    openin_any: "p",
    openout_any: "p",
    shell_escape: "f",
  };
}

function stageUploads(latexCode: string, tmpDir: string): string {
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  return latexCode.replace(UPLOAD_REF_RE, (match, absName?: string, relName?: string) => {
    const fileName = absName || relName;
    if (!fileName) return match;
    const source = path.join(uploadsDir, fileName);
    if (!fs.existsSync(source)) return match;
    const targetDir = path.join(tmpDir, "uploads");
    fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(source, path.join(targetDir, fileName));
    return `{uploads/${fileName}}`;
  });
}

// How many pages the document really takes. The templates that put everything in
// one box never break it: LaTeX reports one page and the text runs off its
// bottom, which the log shows as an overfull \\vbox.
export function readPageCount(log: string, stdout = ""): number | null {
  // TeX wraps its messages at 79 characters, even inside a word. MiKTeX prints
  // this one on the console only.
  const messages = `${log}\n${stdout}`.replace(/\r?\n/g, "");
  const matches = [...messages.matchAll(/Output written on [^(]*(?:\([^)\d][^)]*\)[^(]*)*\((\d+) pages?,/g)];
  if (matches.length === 0) return null;
  const pages = parseInt(matches[matches.length - 1][1], 10);
  const overflow = [...messages.matchAll(/Overfull \\vbox \(([\d.]+)pt too high\) has occurred while \\output/g)].some(
    (m) => parseFloat(m[1]) > 5
  );
  return overflow ? Math.max(pages, 2) : pages;
}

export class LatexCompiler {
  async compile(latexCode: string): Promise<{ pdf: Buffer; pageCount: number | null }> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "latex-"));
    const texFile = path.join(tmpDir, "document.tex");
    const pdfFile = path.join(tmpDir, "document.pdf");
    const logFile = path.join(tmpDir, "document.log");

    const run = () =>
      execFileAsync(
        "pdflatex",
        ["-no-shell-escape", "-interaction=nonstopmode", "-output-directory=.", "document.tex"],
        { cwd: tmpDir, env: texEnv(tmpDir), timeout: 30000, maxBuffer: 10 * 1024 * 1024 }
      );

    try {
      fs.writeFileSync(texFile, stageUploads(latexCode, tmpDir), "utf-8");

      // Two passes so references/layout settle. pdflatex exits non-zero on
      // any recoverable error too; if it still produced a PDF that's
      // usable, so only fail when no PDF was written at all.
      let stdout = "";
      for (let pass = 0; pass < 2; pass++) {
        try {
          stdout = (await run()).stdout;
        } catch (err) {
          if (!fs.existsSync(pdfFile)) throw err;
          stdout = (err as { stdout?: string }).stdout ?? "";
          console.warn("[latex] pdflatex reported errors but produced a PDF:", err instanceof Error ? err.message.split("\n")[0] : err);
        }
      }

      if (!fs.existsSync(pdfFile)) {
        throw new Error("pdflatex did not produce a PDF");
      }

      const pdf = fs.readFileSync(pdfFile);
      const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf-8") : "";
      const pageCount = readPageCount(log, stdout);

      return { pdf, pageCount };
    } catch (error) {
      const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf-8") : "No log file available";
      // The full log is long and mostly noise — the first "!" error line
      // and a few lines after it are what's actually useful.
      const errorIndex = log.indexOf("\n!");
      const excerpt = errorIndex >= 0 ? log.slice(errorIndex, errorIndex + 1500) : log.slice(-1500);
      const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
      throw new Error(`LaTeX compilation error: ${message}\n\nLaTeX log excerpt:\n${excerpt}`);
    } finally {
      this.cleanup(tmpDir);
    }
  }

  private cleanup(dir: string): void {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}
