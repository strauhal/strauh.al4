# Local artwork catalog

[artwork-catalog.json](../assets/timeline/artwork-catalog.json) is the canonical catalog. The artwork panel reads its generated [artwork-catalog.js](../assets/timeline/artwork-catalog.js). The key is the image URL already used by the gallery, so identical labels do not share a lookup key. Each entry keeps the source's record ID, title, facts, and a link to the record. Different reproductions of the same object may point to the same collection record, but each must be verified independently. The page loads the catalog as a local classic script so it also works when opened directly from disk. The panel has no live museum API dependency. A missing record keeps the panel hidden.

The [review ledger](artwork-catalog-review.csv) distinguishes verified records, vague descriptions, unresolved titles, uncertain variants, and candidates that could not be confirmed. Its unit is a distinct gallery image URL or an explicitly reviewed titled link outside the current preview formats. Counts refer to links, since some works have more than one reproduction on the page.

## Coverage

The ledger covers **6,650 links** from the current gallery. It includes 6,644 distinct image URLs matched by the current preview selector and six outside it. The six include four titled links in other formats and two descriptive links with a mixed-case `.Jpeg` suffix. Equal image URLs are counted once.

I screened the full inventory against the collection indexes. The individual title search covered all **4,205** preview-format entries outside the vague-label group, including labels with uncertain title status. A second, broader query covered all **2,119** entries with enough artist or date information to retry after the first search returned no usable hit. The four titled links in other formats and 9 formally untitled works with named artists were researched separately.

**201** links have verified local records. 199 are in the existing image preview formats. The catalog also records 2 verified works in other formats without changing how those links open.

| Outcome | Links |
| --- | ---: |
| Verified local record | 201 |
| Skipped as vague or non-identifying | 2,432 |
| Exact artwork title or identity still uncertain | 1,019 |
| Searched, no verified match | 2,071 |
| Candidate found, evidence insufficient | 785 |
| Ambiguous versions, editions, or impressions | 140 |
| Other format, still unverified | 2 |

The four locally labeled Monet Parliament sunsets now resolve to four distinct source records. For example, the image with the small red sun belongs to the Museum Barberini record, while the pale orange 1904 version belongs to the Musée d’Orsay record. The existing gallery labels were preserved. See the [Museum Barberini collection record](https://sammlung.museum-barberini.de/en/MB-Mon-38_claude-monet-houses-of-parliament-sunset) and the [Musée d’Orsay collection record](https://www.musee-orsay.fr/en/artworks/londres-le-parlement-trouee-de-soleil-dans-le-brouillard-1177).


## Reading the review ledger

- `verified` has a local catalog record. `verified_source` links to the record used.
- `vague_label` identifies a description, placeholder, or filename without enough evidence of a specific title.
- `title_needs_review` still needs a human decision about the site's title or which artwork the label describes.
- `no_verified_match` means the searched sources did not establish the identity.
- `candidate_unverified` means there was a lead, but its image, title, attribution, or date did not establish a match.
- `ambiguous_variants` means several versions or impressions remain plausible, or equivalent gallery labels cannot safely share metadata.
- `unsupported_preview_format_unverified` is a titled gallery link that does not use the current hovering image formats and has no verified match.

The `commons_search` and `commons_retry` columns record the individual search and the follow-up when applicable. Links in `candidate_sources_for_review` are leads for manual review. The panel does not use them. For an unresolved work, start with those links, then look for an accession number or an artist's catalogue raisonné. Promote it only after confirming the specific version or impression.

## Review workflow

1. Start with the gallery in [art.html](../art.html). Keep the original label and exact image URL. Filter the ledger by status and work in gallery order so every entry gets a disposition.
2. A specific title can be researched even when the gallery omits the artist or date. Keep descriptive labels, uncertain transcriptions, unidentified artist prefixes, and files titled only “Untitled” in their respective review categories until a source identifies them.
3. Search the institution's collection first. Use an accession number, collection record ID, or a confirmed match to the reproduction. Compare medium, artist, date, and variant details before accepting the match. If several impressions, copies, editions, or same-title paintings remain plausible, leave the entry out and record why.
4. Store only facts that the linked record supports. Prefer the holding institution. Use a secondary catalog only where the work's identification can be corroborated. Keep a direct source link and describe how the identity was verified. Do not infer collection, dates, biography, or description from filenames.
5. Publish verified entries through the review command below. Check the selected artwork, another artwork with a similar label, and an unresolved entry on the Safari file URL. Verify the image remains centered and the panel stays hidden for missing records.

The catalog checks used official collection data from the [Art Institute of Chicago](https://github.com/art-institute-of-chicago/api-data), [Cleveland Museum of Art](https://github.com/ClevelandMuseumArt/openaccess), [Metropolitan Museum of Art](https://github.com/metmuseum/openaccess), [Museum of Modern Art](https://github.com/MuseumofModernArt/collection), [National Gallery of Art](https://github.com/NationalGalleryOfArt/opendata), and [Tate](https://github.com/tategallery/collection/tree/master). Additional discovery used [Artnap's collection index](https://huggingface.co/datasets/artnap/public-domain-artworks), [Wikidata](https://www.wikidata.org/), the [art-historical Wikidata dataset](https://zenodo.org/records/17448419), [Wikimedia Commons](https://commons.wikimedia.org/), and [WikiArt](https://www.wikiart.org/).

A close image match can distinguish compositions, but it does not necessarily identify a specific print impression or edition. Missing or inconclusive records remain in the ledger for individual source research.

## Running the artwork review

The [review command](../scripts/review_artwork_catalog.py) uses Python’s standard library. Its evidence-first approach follows Seeker’s practice of treating actual matching images as evidence and generic search labels as leads. It runs independently of Seeker and the art page.

```sh
python3 scripts/review_artwork_catalog.py queue --contains 'caravaggio|vermeer' --limit 25
python3 scripts/review_artwork_catalog.py queue --contains 'goltzius' --limit 5 --chicago
python3 scripts/review_artwork_catalog.py apply /path/to/verified-batch.json
python3 scripts/review_artwork_catalog.py check
```

Use `--offset` and `--limit` to page through unresolved keys. The queue includes exact image URLs, existing leads, and a web search per label. The optional Chicago lookup makes one anonymous, paced request per selected label and returns up to five unverified candidates with collection links and available metadata. The candidate results can include irrelevant works or different impressions. The command does not perform visual matching or automatically accept any result. See the [Chicago API documentation](https://api.artic.edu/docs/).

An approved batch is a JSON array. Each item has an `artwork_key` from the queue and a `record` with `title`, `recordId`, `museum`, `url`, `facts`, and `verification`. Use the facts array for artist, date, medium, and dimensions supported by the sources. Add an optional `description` in your own words and summarize the image comparison in `verification`. The command validates the full batch before writing and updates JSON, the browser script, and the ledger together. To regenerate the browser script after correcting an existing fact in JSON, apply a file containing `[]`. Use `check` to detect catalog or ledger drift.

### Follow-up review findings

Manual comparison with collection images or documented reproductions resolved 21 gallery links that the earlier index passes left unverified. They include cropped or photographed reproductions, labels that lead with the artist’s name, and works whose collection results were missing or used different titles. For example, the earlier matching code discarded some cropped/detail candidates and required high similarity before consulting structured metadata. Direct comparison also revealed a mislabeled gallery image. The pink Wangechi Mutu diptych is [Yo Mama](https://www.moma.org/collection/works/96792), even though the existing label names a different work.

| Still unresolved | Evidence needed |
| --- | --- |
| Portrait of a Young Woman, labeled Petrus Christus | The gallery shows a woman in a white head covering with her hands in view. [Berlin’s painting](https://id.smb.museum/object/870214) shows a different sitter and composition. Identify the actual image before attaching a record. |
| Lady Agnew of Lochnaw, labeled John Singer Sargent | The gallery shows a standing figure. The [Scottish National Gallery record](https://www.nationalgalleries.org/art-and-artists/5396/null) shows Lady Agnew seated. Identify the standing figure first. |
| Marcus Curtius and related Goltzius print labels | The Chicago search yields several print objects. Same design and title are insufficient to confirm an impression. Check visible plate margins or collection provenance before attaching object-level details. |
| The Land of Make Believe, labeled Jaro Hess | A print source was found, but the gallery asset could not be retrieved for comparison during the review. Compare the edition imprint when the image is accessible. |

The runtime selector recognizes 6,644 gallery image URLs. At the Witz audit, 185 had catalog records and 6,459 lacked records, including vague labels. This group includes entries whose title still needs verification, so it is not a count of confirmed titles.

### Catalog-to-gallery audit

The original Witz JPEG was present and displayed. Its exact key had an earlier `candidate_unverified` result with `no_image_confirmation` and no catalog entry. The gallery reproduction matches the museum’s plate of inventory 1843-11, so the record now uses that same JPEG key. [Geneva museum plate and inventory](https://www.mahmah.ch/sites/default/files/pdf/2023-02/web_N.MAH_concept-musee_MAH_DEF_13.01.2023.pdf#page=18)

All 187 catalog keys resolved to gallery anchors, with no collisions after browser URL normalization. All 185 previewable records rendered their expected titles and source links in Chromium on `file://` with test images, isolating the catalog mapping and panel code from image hosting. The Schiele AVIF and Varo HEIC records retain their existing direct links outside the preview selector.

Two previously verified paintings already had matching keys but their image URLs returned 404. The Rubens link now uses the matching JPEG found in the gallery’s upstream repository. Goya’s `Saturn` uses a Commons JPEG identified as Prado P000763. Both replacements rendered with real images and their existing collection sources in the local Chromium test. [Alte Pinakothek record](https://www.sammlung.pinakothek.de/en/artwork/5RGQJo84z3) · [Prado record](https://www.museodelprado.es/en/the-collection/art-work/saturn/18110a75-b0e7-430c-bc73-2a4d55893bd6)

### Museum-export research and artist biographies

The seeker can match labels against the public collection exports from [MoMA](https://github.com/MuseumofModernArt/collection) and the [National Gallery of Art](https://github.com/NationalGalleryOfArt/opendata) without contacting either museum during the run. Keep the downloaded research exports outside the project. The gallery uses the much smaller local, reviewed catalog.

```sh
python3 scripts/review_artwork_catalog.py queue --limit 7000 \
  --moma-csv /path/to/Artworks.csv \
  --nga-csv /path/to/objects.csv \
  --nga-images-csv /path/to/published_images.csv > /path/to/review-queue.json
```

The results include titles, artists, dates, medium, dimensions, object links and image leads where available. Title-only leads are labeled. The queue includes an artist biography search link. Compare each exact gallery image to the object record and distinguish versions, crops, installation photos, and photos of labels. Artist life dates in an export can help disambiguate names. For biography copy, use a museum or comparable institutional source and summarize in your own words.

Set `record.artistBiography` to an object with `text` (up to 240 characters) and `url` (a direct HTTPS source). To add or revise a bio on an already verified record, submit a batch item with only `artwork_key` and `artist_biography` (the same two-field object). This path preserves the artwork's identity, facts, and object source. The card shows the local summary and a separate Artist biography link.

The MoMA pass screened 4,031 unresolved links and produced 96 leads for 45 links. The later NGA pass screened 4,026 still-unresolved links and produced 125 leads for 51 links. Some gallery keys had leads in both indexes. Eleven exact images were verified across the follow-up, and the existing Nighthawks record gained a sourced biography. At the end of the pass, 4,020 non-vague links still lacked verified records. Index coverage, missing gallery images or reference images, and ambiguous editions constrain automated discovery.

| Example | Gallery-image finding |
| --- | --- |
| Labeled Dirck van Baburen, The Lute Player | The gallery image is Greuze’s *The Guitar Player* (M.Ob.914 MNW), verified against the Warsaw museum’s published image. The Utrecht museum’s Baburen painting is a different composition. The existing gallery label remains searchable. |
| Labeled Poppies, Isles of Shoals | The image matches the Met’s *Celia Thaxter’s Garden* rather than the similarly named NGA painting. |
| Christina’s World | The framed painting was verified. A separate photograph that shows only the wall label remains outside the artwork catalog. |
| Watson and the Shark | Multiple closely related versions survive. The gallery reproduction needs distinguishing visual or provenance evidence before assigning a collection record. |
| The Starry Night | The matching MoMA work was found, but the exact gallery image did not load for comparison during this pass. |

## Local progress dashboard

Run the [dashboard server](../scripts/artwork_seeker_server.py) and open [Artwork Seeker](http://127.0.0.1:18766/) in Safari. The dashboard polls the local server for the index stage, completed screening batches, open review entries and new verified catalog records. Click an entry to compare its image with candidate sources and save a review note. Use the existing `apply` command to publish a separately verified batch. The dashboard updates when the ledger changes.

```sh
python3 scripts/artwork_seeker_server.py \
  --moma-csv /path/to/Artworks.csv \
  --nga-csv /path/to/objects.csv \
  --nga-images-csv /path/to/published_images.csv \
  --notes /path/to/artwork-review-notes.json
```

Use a stable local path for notes to retain them between runs. The server binds to loopback and needs at least one collection export. Screening generates leads for review. The art gallery continues to load its catalog directly from disk and does not depend on the dashboard.

The dashboard’s first scan screened 4,020 unresolved ledger entries and surfaced 228 with current or earlier leads before manual review. Two subsequent verified batches added the Memling triptych, Titian’s later London version of *The Tribute Money*, and Sargent’s *The Daughters of Edward Darley Boit*. Notes preserve unresolved identifications for the Holbein label, Rembrandt print impression and Copley versions.

### Conservative match expansion

The seeker normalizes case, accents and punctuation. It can suggest a one-letter edit or adjacent transposition in a sufficiently long title or artist token when the remaining words and dates corroborate the match. One leading article can differ when the artist and date still agree. Generic titles and numerical variants do not qualify for fuzzy matching. An exact normalized title and artist with a compatible date can be likely, while incomplete or near matches remain provisional. When sources point to distinct objects, the dashboard keeps the alternatives together for review. No lead is published automatically.

The Cleveland Museum of Art collection export can be included with `--cleveland-csv /path/to/artworks.csv`. Adding Cleveland to MoMA and the NGA raised the number of open entries with current indexed leads from 71 to 83 before manual verification. The rerun screened 4,017 entries. Two image-verified Homer paintings were published in separate batches, bringing the catalog to 203 verified gallery keys. Of the 4,015 still open, 23 have a likely lead, 23 have a provisional lead, 35 have competing records, 142 have only earlier leads and 3,792 have no indexed lead.

The color paintings of *The Bright Side* and *Snap the Whip* were distinguished from later prints. The mountain ridge behind the schoolhouse distinguishes the Butler painting of *Snap the Whip* from the same-year Met study. The Cleveland *Olympia* leads are etchings rather than the painting indicated by the local label. A similarly titled NGA photograph for *The City of Ambition* remains unverified because the title and date clues do not establish the image.

## Page size and maintenance

The panel's former museum query, matching, timeout, retry, and result-cache code was replaced by a single local catalog load. Search and randomize now share their existing result layout, and the page takes detached copies of its parsed artwork links instead of parsing the whole gallery a second time. The gallery markup and its link order are still the source for the original view and century links.

Keep the gallery links in the HTML unless a separate change explicitly preserves initial rendering, search indexing, existing anchors, and the site's source-parallax display. An optional later extraction of the remaining gallery controls should be checked against the 6,972 paragraph links, search and randomize output, century restoration, desktop image placement, and touch handling before moving it into a shared script.
