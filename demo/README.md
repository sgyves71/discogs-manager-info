# DiscKeeper sample collection

Run from the project root with Docker in Linux container mode.

```sh
docker build -f Dockerfile.stage -t disckeeper-demo .
docker run --rm --init -p 127.0.0.1:5180:5174 disckeeper-demo --demo-catalog
```

Open http://127.0.0.1:5180/ and choose **Catalog**, then **Cover Grid**. Open **Quiet Hours** or **Night Bus** to try the first track. The second track has no local copy. Use **Search & Scan** to look up a fictional album by title or catalog number. All nine entries are already in the catalog, so a duplicate add should be rejected.

The collection, descriptions, prices and artwork are fictional. The two original instrumental samples were generated with OpenAI Sound. The app uses mocked Discogs data. External links open in your browser. Stop the container with Ctrl+C. The next run starts with a fresh collection.

To run the automated catalog verification in a separate offline container:

```sh
docker run --rm --init --network none disckeeper-demo --verify-demo-catalog
```

The regular Stage suite uses its own two-record seed. It verifies both covers against the original JPEGs. The demo verification uses nine albums and checks every cover, tracklist and saved pricing record, then exercises browser playback.
