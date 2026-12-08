# The Oracle of Maybe

[Open Angel & Devil](https://liliprincess216.github.io/oracle-of-maybe/)

Give one question to two voices. The angel offers a constructive response, the devil challenges your reasoning, and both remember earlier turns in the tab. The illustrated demo supports English and Chinese.

## Run the web edition

Open the link in a WebGPU-capable browser. Sending the first message downloads Qwen2.5-1.5B-Instruct (about 1 GB); subsequent visits can reuse the cached files. Generation runs on the visitor’s device. **New conversation** clears the current thread.

To run your own copy, serve this directory over HTTPS or use `python3 -m http.server 8000` and open http://localhost:8000. The page, character drawings, conversation UI and model adapter are in `index.html`, `style.css`, `app.js` and `browser-qwen.mjs`.

## Original Mac edition

`Angel-Devil-Mac.zip` contains the original illustrated project, Node server, Llama launcher and prompt source. Unzip and follow its README to use a local Qwen GGUF.
