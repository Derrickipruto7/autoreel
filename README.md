# AutoReel (browser edition)

Make short vertical videos from an idea, entirely in your browser. Works on GitHub Pages: no server, no install.

**How it works:** an AI writes the script (your free API key), you edit it, then the page draws captions over your pictures/clips (or Pexels stock footage, or animated backgrounds) and records the video in real time.

## Use it
Open the page in **Chrome or Edge on a computer**, add a free AI key under *AI & stock footage keys* (Gemini or Groq), type a topic, write the script, edit it, press **Make the video**. Keep the tab open and visible while it records (a 45 s video takes about 45 s).

## Limits (compared with the Python version)
- **Voice-over:** browsers can't save their built-in voice directly. Tick the voice option and, when Chrome asks, share **This tab** with **Share tab audio**. Otherwise the video is silent (captions + optional music).
- Output is MP4 or WEBM depending on the browser, recorded in real time.
- Stock footage needs a free Pexels key; if the network or browser blocks the download, animated backgrounds are used.
- Keys are stored only in your browser. Use free keys and not on shared computers.

## Deploy
Put these files at the root of a repo, then **Settings → Pages → Deploy from a branch → main → / (root)**.

## Licence
MIT. Only use music and footage you have the right to use.
