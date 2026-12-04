import * as vscode from 'vscode';

const IGNORED_LANGUAGES = new Set([
  'Log',
  'log',
  'output',
  'Output',
  'search-result',
  'Search Results',
  'git',
  'git-commit',
  'git-rebase',
  'diff',
]);

const IGNORED_SCHEMES = new Set(['output', 'git', 'gitlens', 'vscode', 'comment', 'walkthrough', 'search-editor']);
const PREVIEW_LENGTH = 14;
const PREVIEW_LIMIT = 3;
const PREVIEW_BUFFER_LIMIT = 128;

export interface TypingBatch {
  lines: number;
  chars: number;
  at: number;
  codePreview: string[];
}

/**
 * Counts code the human actually typed. Huge pastes, formatter edits and
 * background document changes are ignored, so the pet cannot be fed by
 * pasting a whole repository.
 */
export class TypingTracker implements vscode.Disposable {
  private readonly disposable: vscode.Disposable;
  private pendingLines = 0;
  private pendingChars = 0;
  private pendingCode = '';
  private pendingCodeEnd: number | undefined;
  private pendingCodeDocument = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(
    private readonly onBatch: (batch: TypingBatch) => void,
    private readonly maxLines: () => number,
  ) {
    this.disposable = vscode.workspace.onDidChangeTextDocument((event) => this.handleChange(event));
  }

  dispose(): void {
    this.disposed = true;
    this.flush();
    this.disposable.dispose();
  }

  private handleChange(event: vscode.TextDocumentChangeEvent): void {
    if (this.disposed || event.contentChanges.length === 0) {
      return;
    }
    const document = event.document;
    if (IGNORED_SCHEMES.has(document.uri.scheme) || IGNORED_LANGUAGES.has(document.languageId)) {
      return;
    }
    // Only the document in the active editor counts. This filters formatters,
    // git operations and other programmatic edits happening in the background.
    const active = vscode.window.activeTextEditor?.document;
    const documentUri = document.uri.toString();
    if (!active || active.uri.toString() !== documentUri) {
      return;
    }
    if (this.pendingCodeDocument !== documentUri) {
      this.pendingCode = '';
      this.pendingCodeEnd = undefined;
      this.pendingCodeDocument = documentUri;
    }

    const limit = Math.max(1, this.maxLines());
    let lines = 0;
    let chars = 0;

    for (const change of event.contentChanges) {
      const text = change.text;
      const adjacent = event.contentChanges.length === 1 && this.pendingCodeEnd !== undefined &&
        this.pendingCodeDocument === documentUri && this.pendingCodeEnd === change.rangeOffset;
      this.pendingCodeEnd = undefined;
      if (text.length === 0 || text.length > 2_000) {
        continue;
      }
      const newlineCount = (text.match(/\n/g) ?? []).length;
      // A large replacement is a paste, a refactor or a generated file.
      if (newlineCount > limit || change.rangeLength > 400) {
        continue;
      }
      if (newlineCount === 0 && text.length > 240 && change.rangeLength === 0) {
        continue;
      }
      lines += newlineCount;
      const visibleChars = text.replace(/\s/g, '').length;
      chars += Math.min(visibleChars, 1_000);
      if (visibleChars > 0 || (adjacent && this.pendingCode.length > 0)) {
        const separator = !adjacent && this.pendingCode.length > 0 ? '\n' : '';
        const fragment = adjacent ? text : text.trimStart();
        this.pendingCode += (separator + fragment).slice(0, PREVIEW_BUFFER_LIMIT - this.pendingCode.length);
        if (event.contentChanges.length === 1 && Number.isInteger(change.rangeOffset)) {
          this.pendingCodeEnd = change.rangeOffset + text.length;
        }
      }
    }

    if (lines === 0 && chars === 0) {
      return;
    }

    this.pendingLines = Math.min(this.pendingLines + lines, limit * 3);
    this.pendingChars = Math.min(this.pendingChars + chars, 4_000);
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.timer) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.flush();
    }, 450);
  }

  private flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (this.pendingLines === 0 && this.pendingChars === 0) {
      return;
    }
    const codePreview: string[] = [];
    for (const line of this.pendingCode.split(/\r?\n/)) {
      const characters = [...line.replace(/\t/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').trim()];
      for (let offset = 0; offset < characters.length && codePreview.length < PREVIEW_LIMIT; offset += PREVIEW_LENGTH) {
        const snippet = characters.slice(offset, offset + PREVIEW_LENGTH).join('').trim();
        if (snippet) {
          codePreview.push(snippet);
        }
      }
    }

    const batch: TypingBatch = {
      lines: this.pendingLines,
      chars: this.pendingChars,
      at: Date.now(),
      codePreview,
    };
    this.pendingLines = 0;
    this.pendingChars = 0;
    this.pendingCode = '';
    this.pendingCodeEnd = undefined;
    this.pendingCodeDocument = '';
    this.onBatch(batch);
  }
}
