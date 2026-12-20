# A worked example

One page with one section, written by hand. It uses fields from the table above: a page (`slug`, `nav`, `seo`) and a
`prose` section whose `heading` and `body` are bilingual text (the `prose` props are in `SECTION-PROPS.md`):

```json
{
  "slug": "our-story",
  "nav": { "label": { "el": "Η ιστορία μας", "en": "Our story" }, "order": 5, "area": "header" },
  "seo": {
    "title": { "el": "Η ιστορία μας", "en": "Our story" },
    "description": { "el": "Πώς ξεκίνησε το ιατρείο.", "en": "How the office began." }
  },
  "sections": [
    {
      "type": "prose",
      "props": {
        "heading": { "el": "Η ιστορία μας", "en": "Our story" },
        "body": { "el": "Το ιατρείο ξεκίνησε το 2010.", "en": "The office opened in 2010." }
      }
    }
  ]
}
```

Add it to the `pages` list of a test site's file and reload the editor: the page is listed with the others, and
the site's header menu gets an entry "Our story" / «Η ιστορία μας» (`nav.order` places it among the other entries).
In the editor you would get the same result with the page and section pickers; the file is what both write. What happens when a value is wrong is described under
"Format-checked contact values" below, and the office in
[`DEVELOPER-GUIDE.md`](../DEVELOPER-GUIDE/README.md) ("Try it") has you try it on a test site.
