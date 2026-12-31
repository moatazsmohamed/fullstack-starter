import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const rule = 'starter-rtl/no-physical-direction';

async function reports(code, filePath) {
  const [result] = await new ESLint().lintText(code, { filePath });
  return result.messages.filter((message) => message.ruleId === rule);
}

describe('public RTL/LTR lint through the repository ESLint config', () => {
  it('flags physical utilities, including variants and conditional strings, in actual public paths', async () => {
    const code =
      'export function Example({flag}) { return <div className={flag ? "md:ml-2 text-left" : "right-0 rounded-tr-md"} /> }';
    for (const path of [
      'src/components/test-fixture.tsx',
      'src/app/(arabic)/fixture/page.tsx',
      'src/app/en/fixture/page.tsx',
    ])
      expect(await reports(code, path)).toHaveLength(4);
  });
  it('flags physical inline styles and value-specific left/right alignment', async () => {
    const result = await reports(
      'export function Example(){return <div style={{marginLeft: 8, borderTopRightRadius: 2, textAlign: "left", paddingInlineStart: 9}} />}',
      'src/components/test-fixture.tsx',
    );
    expect(result).toHaveLength(3);
  });
  it('accepts logical styles and utility classes, and does not flag dir/language semantics', async () => {
    const code =
      'export function Example(){return <div dir="ltr" className="ms-2 text-start rounded-se-md end-0" style={{marginInlineStart: 9,textAlign:"start"}} /> }';
    expect(await reports(code, 'src/components/test-fixture.tsx')).toHaveLength(0);
  });
  it('leaves the separate Arabic-only admin unmodified and allows a documented physical exception', async () => {
    const code = 'export function Example(){return <div className="left-2" /> }';
    expect(await reports(code, 'src/app/admin/test-fixture.tsx')).toHaveLength(0);
    expect(
      await reports(
        '/* eslint-disable starter-rtl/no-physical-direction -- Map marker uses fixed physical screen coordinates. */\n' +
          code,
        'src/components/test-fixture.tsx',
      ),
    ).toHaveLength(0);
  });
});
