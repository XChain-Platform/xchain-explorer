# Explorer component style guide

The live catalogue at `/styleguide` is the source of truth for reusable Explorer components and patterns. It uses the standard Explorer page header, an introduction to the catalogue, usage notes, a preview-width bar, section navigation, and live examples built from production components.

The preview bar offers Phone (390px), Tablet (768px), and Desktop (1280px). Desktop is the default. Selecting another width writes `?view=phone` or `?view=tablet` to the URL so the choice survives reloads and can be shared. Returning to Desktop removes the query parameter. Template examples show all three widths together.

## Catalogue sections

Section modules live in `src/style-guide/sections/`. The page discovers every `.jsx` file in that directory with an eager `import.meta.glob`, sorts the modules by their numeric `order`, and renders each module's default component. The same metadata builds the jump picker and linked section index.

Each module exports:

```jsx
export const order = 90;

export const sections = [
    { id: 'example-component', title: 'Example component' },
];

export default function ExampleSection() {
    return (
        <Section id="example-component" title="Example component">
            <Guidance {...guidance} />
            <Markup>{`<ExampleComponent />`}</Markup>
            <LiveExample label="Example component">
                <ExampleComponent />
            </LiveExample>
        </Section>
    );
}
```

`order` controls the module's position in the catalogue. Every item in `sections` must describe one rendered `Section`: its `id` must match the rendered anchor and its `title` is used by both navigation controls. A module may render several related sections.

## Adding a section

1. Add or extend a module under `src/style-guide/sections/`.
2. Export a unique numeric `order` and the complete `sections` metadata array.
3. Build each entry with the helpers from `src/style-guide/kit.jsx`: `Section`, `Guidance`, `Markup`, `LiveExample`, and `TemplateExample` as appropriate.
4. Use production components with local fixture data. Do not fetch remote data from a style-guide section.
5. Keep examples deterministic and interactive. Use `LiveExample` for the selected preview width and `TemplateExample` only when all three widths need to be compared.
6. Add focused coverage under `test/style-guide/` and run the style-guide page test.

The measured survey files in `src/style-guide/surveyData.json` and `src/style-guide/explorerRules.json` remain regression evidence for the established Explorer rules. They are not the page registry.
