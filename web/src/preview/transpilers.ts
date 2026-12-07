import type { JsMode } from '../domain/types';

export interface TranspileResult {
  code: string;
  errors?: { lineNumber: number; message: string }[];
}

// JS/DSL: 'js' passes through (ZenUML DSL is sent as-is). ES6/TS/Coffee transpile.
export async function computeJs(code: string, mode: JsMode): Promise<TranspileResult> {
  switch (mode) {
    case 'js':
      return { code };
    case 'es6': {
      const Babel = await import('@babel/standalone');
      return { code: Babel.transform(code, { presets: ['env'] }).code ?? '' };
    }
    case 'typescript': {
      const ts = (await import('typescript')).default;
      return { code: ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ES2015 } }).outputText };
    }
    case 'coffeescript': {
      const coffee = (await import('coffeescript')).default;
      return { code: coffee.compile(code) };
    }
    default:
      return { code };
  }
}
