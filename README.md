<div align="center">
  <img src="gui/public/mirutl-logo.png" width="104" alt="MiruTL Studio logo">
  <h1>MiruTL Studio</h1>
  <p><strong>Translate, retouch, and typeset comics on your PC.</strong></p>
  <p>
    <a href="https://github.com/Jailbirdss/MiruTL/releases/tag/v0.1.3"><img alt="Windows x64 release" src="https://img.shields.io/badge/Windows_x64-v0.1.3-7356C6?style=for-the-badge"></a>
    <a href="#tech-stack"><img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-1988A5?style=for-the-badge&logo=tauri&logoColor=white"></a>
    <a href="#tech-stack"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-171717?style=for-the-badge&logo=nextdotjs"></a>
    <a href="#run-from-source"><img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-346D9E?style=for-the-badge&logo=python&logoColor=white"></a>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-4C956C?style=for-the-badge"></a>
  </p>
  <p><a href="#install-on-windows">Install</a> · <a href="#features">Features</a> · <a href="#gallery">Gallery</a> · <a href="#tech-stack">Tech stack</a> · <a href="#run-from-source">Build</a></p>
</div>

## Overview

MiruTL Studio is a Windows desktop editor for translating manga, manhwa, and manhua. It detects text and speech bubbles, reads them with OCR, cleans the original lettering, and places translated text back into the comic. You can review every page and adjust its lettering before exporting.

Detection, OCR, inpainting, and typesetting run on your computer. When you select a hosted translation service, MiruTL sends the recognized text and translation instructions to that service using your API key.

## Features

| Feature | What you can do |
| --- | --- |
| **Local detection and OCR** | Find bubbles and text regions, including vertical Japanese text, and read Japanese, Korean, and Chinese. |
| **Translation providers** | Use OpenRouter, OpenAI, Anthropic, Gemini, Mistral, or an OpenAI-compatible endpoint. Set a model and glossary for your project. |
| **Compare slider** | Slide between the aligned original and translated page to review lettering placement and cleaned artwork. |
| **Bubble editor** | Edit wording, font, size, color, rotation, and position for individual bubbles. |
| **Artwork restoration** | Recover original artwork with the restore brush or paint over leftover text with a custom color. |
| **Batch and export** | Import images or ZIP archives, reorder pages, and export images, PDF, ZIP, or CBZ. Save editable work as a `.mirutl` project. |
| **Illustrated onboarding** | Follow the first-run OpenRouter guide, then test your selected model in Settings. |

## Gallery

### Compare original and translated pages

<img src="assets/readme/compare.webp" width="960" alt="Light-theme Compare view with the original and translated comic aligned at the slider">

| Bubble editor | Artwork restoration |
| --- | --- |
| <img src="assets/readme/editor.webp" width="470" alt="Light-theme bubble editor with editable text and fonts"> | <img src="assets/readme/restore.webp" width="470" alt="Light-theme artwork restoration view with painting, erase, and pan tools"> |

<details>
<summary>First-run OpenRouter guide</summary>
<br>
<img src="assets/readme/guide.webp" width="960" alt="Light-theme illustrated OpenRouter API key guide">
</details>

<details>
<summary>Batch import, provider settings, and export</summary>
<br>
<img src="assets/readme/import.webp" width="960" alt="Light-theme batch import with single-image, bulk, and ZIP modes and source and target language controls">
<img src="assets/readme/provider.webp" width="960" alt="Light-theme API settings with a provider selector, blank access key and model fields, and a Test key button">
<img src="assets/readme/export.webp" width="960" alt="Light-theme export menu showing image download, PDF export, and editable project options">
</details>

## Install on Windows

1. Download the [Windows x64 installer](https://github.com/Jailbirdss/MiruTL/releases/tag/v0.1.3) and run it. It installs a bundled Python CPU runtime and downloads OCR, detection, and inpainting models during setup.
2. Keep the connection open until setup finishes. A fresh setup downloads about 1 GB of models in addition to the installer. Rerunning setup reuses verified model files and resumes interrupted downloads where supported.
3. Open MiruTL Studio. Follow the first-run guide or reopen it from **Settings**, under **API Key**. With OpenRouter, you can start with the [`openrouter/free` model](https://openrouter.ai/openrouter/free). Free providers apply usage limits.
4. Choose source and target languages, then add a comic page, a batch, or a ZIP. Select the source language manually when you already know it, especially on pages with sparse or mixed text.
5. Review the page in **Compare** or **Bubbles & Edit**, then export it.

For custom providers, enter the OpenAI-compatible API base ending in `/v1` or the full chat completions URL. Use the exact model ID supplied by your provider. MiruTL stores its local models and working files in `%LOCALAPPDATA%\com.mirutl.studio`.

## Tech stack

| Layer | Tools |
| --- | --- |
| **Windows desktop** | Tauri 2, Rust, WebView2, NSIS |
| **Editor** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Framer Motion |
| **Local API** | Python 3.12, FastAPI, Uvicorn |
| **Vision** | PyTorch, Transformers, RT-DETR, Manga OCR, EasyOCR, PaddleOCR |
| **Image processing** | LaMa, OpenCV, Pillow |

## Run from source

Install Python 3.12 and Node.js 20.9 or later. Run these commands from PowerShell.

```powershell
git clone https://github.com/Jailbirdss/MiruTL.git
Set-Location MiruTL
py -3.12 -m venv .venv
.venv/Scripts/python.exe setup_env.py
npm --prefix gui ci
.venv/Scripts/python.exe run_gui.py
```

Add `--cpu` to `setup_env.py` to select CPU wheels. The development UI uses port 3005 and the local API binds to `127.0.0.1:8000`. Models may download on first use.

<details>
<summary>Build the Windows desktop app</summary>

Install the Rust stable MSVC toolchain, C++ Build Tools with the Windows SDK, and WebView2. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

From `gui`, use `npm run tauri -- dev` for desktop development or `npm run tauri -- build --no-bundle` for a standalone build that uses the checkout's `.venv`. Close any other MiruTL instance or server using port 8000 first.

To build the NSIS installer, use a Windows x64 release environment with the Python dependencies and all required model caches populated. From the repository root, stage the CPU runtime and then build.

```powershell
.venv/Scripts/python.exe -m pip install --target gui/src-tauri/target/installer-payload/python/Lib/site-packages --no-deps --index-url https://download.pytorch.org/whl/cpu torch==2.6.0+cpu torchvision==0.21.0+cpu
.venv/Scripts/python.exe -B gui/src-tauri/stage_installer.py
Set-Location gui
npm run tauri -- build --target x86_64-pc-windows-msvc --config src-tauri/tauri.installer.conf.json
```

The installer appears in `gui/src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.

</details>

## Support

Share reproducible bugs and feature requests on [GitHub Issues](https://github.com/Jailbirdss/MiruTL/issues). You can support development by [starring MiruTL](https://github.com/Jailbirdss/MiruTL), or through [Saweria](https://saweria.co/mornyehusband) and [Trakteer](https://trakteer.id/crosselle).

## License

MiruTL source code is available under the [MIT License](LICENSE). Third-party dependencies, fonts, model weights, and comic artwork shown in screenshots retain their respective terms.
