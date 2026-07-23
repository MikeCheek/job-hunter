import { exec } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

const execAsync = promisify(exec);

export class LatexCompiler {
  async compile(latexCode: string): Promise<Buffer> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "latex-"));
    const texFile = path.join(tmpDir, "document.tex");
    const pdfFile = path.join(tmpDir, "document.pdf");

    try {
      fs.writeFileSync(texFile, latexCode, "utf-8");

      await execAsync(`pdflatex -interaction=nonstopmode -output-directory="${tmpDir}" "${texFile}"`, {
        timeout: 30000,
      });
      await execAsync(`pdflatex -interaction=nonstopmode -output-directory="${tmpDir}" "${texFile}"`, {
        timeout: 30000,
      });

      if (!fs.existsSync(pdfFile)) {
        const logFile = path.join(tmpDir, "document.log");
        const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf-8") : "No log file found";
        throw new Error(`LaTeX compilation failed. Log:\n${log}`);
      }

      return fs.readFileSync(pdfFile);
    } catch (error: any) {
      const logFile = path.join(tmpDir, "document.log");
      const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf-8") : "No log file available";
      throw new Error(`LaTeX compilation error: ${error.message}\n\nLaTeX Log:\n${log}`);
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
