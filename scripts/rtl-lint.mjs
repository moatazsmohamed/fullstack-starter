// Narrow syntax lint for shared public JSX; CSS modules, dynamic/generated
// class names, SVG coordinate semantics and visual reflow still need review.
const physicalClass =
  /^(?:-?(?:m[lr]|p[lr]|left|right|scroll-m[lr]|scroll-p[lr])(?:-|$)|(?:border|rounded)-(?:l|r|tl|tr|bl|br)(?:-|$)|(?:text|float|clear|origin)-(?:left|right)(?:-|$))/;
const physicalStyle =
  /^(?:left|right|(?:margin|padding|scrollMargin|scrollPadding)(?:Left|Right)|border(?:Left|Right)(?:Width|Color|Style)?|border(?:Top|Bottom)(?:Left|Right)Radius)$/;

function staticStrings(node) {
  if (!node) return [];
  if (node.type === 'Literal' && typeof node.value === 'string') return [node.value];
  if (node.type === 'TemplateLiteral') return node.quasis.map((part) => part.value.cooked ?? '');
  if (node.type === 'JSXExpressionContainer') return staticStrings(node.expression);
  if (node.type === 'ConditionalExpression')
    return [...staticStrings(node.consequent), ...staticStrings(node.alternate)];
  if (node.type === 'LogicalExpression')
    return [...staticStrings(node.left), ...staticStrings(node.right)];
  if (node.type === 'ArrayExpression') return node.elements.flatMap(staticStrings);
  if (node.type === 'CallExpression') return node.arguments.flatMap(staticStrings);
  if (node.type === 'ObjectExpression')
    return node.properties.flatMap((property) =>
      property.type === 'Property' ? staticStrings(property.key) : [],
    );
  return [];
}

function objects(node) {
  if (!node) return [];
  if (node.type === 'ObjectExpression') return [node];
  if (node.type === 'ConditionalExpression')
    return [...objects(node.consequent), ...objects(node.alternate)];
  if (node.type === 'LogicalExpression') return [...objects(node.left), ...objects(node.right)];
  return [];
}

function physicalUtility(token) {
  const utility = token.split(':').at(-1).replace(/^!|!$/g, '');
  return physicalClass.test(utility);
}

export const noPhysicalDirection = {
  meta: {
    type: 'problem',
    schema: [],
    docs: { description: 'Prefer direction-neutral logical properties in public JSX.' },
    messages: {
      utility:
        'Use logical start/end utilities instead of physical "{{name}}" in shared public JSX.',
      style:
        'Use logical CSS properties or values instead of physical "{{name}}" in shared public JSX.',
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.type !== 'JSXIdentifier') return;
        if (node.name.name === 'className') {
          const tokens = new Set(
            staticStrings(node.value)
              .flatMap((value) => value.split(/\s+/))
              .filter(Boolean),
          );
          for (const token of tokens) {
            if (physicalUtility(token))
              context.report({ node, messageId: 'utility', data: { name: token } });
          }
        }
        if (node.name.name === 'style' && node.value?.type === 'JSXExpressionContainer') {
          for (const object of objects(node.value.expression)) {
            for (const property of object.properties) {
              if (property.type !== 'Property') continue;
              const name =
                !property.computed && property.key.type === 'Identifier'
                  ? property.key.name
                  : property.key.value;
              if (typeof name !== 'string') continue;
              const physicalValue =
                ['textAlign', 'float', 'clear'].includes(name) &&
                staticStrings(property.value).some((value) => ['left', 'right'].includes(value));
              if (physicalStyle.test(name) || physicalValue)
                context.report({ node: property, messageId: 'style', data: { name } });
            }
          }
        }
      },
    };
  },
};

const rtlLint = { rules: { 'no-physical-direction': noPhysicalDirection } };
export default rtlLint;
