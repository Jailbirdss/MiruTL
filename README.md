<div align="center">
  <img src="gui/public/mirutl-logo.png" width="104" alt="MiruTL Studio logo">
  <h1>MiruTL Studio</h1>
  <p><strong>Translate, retouch, and typeset comics on your PC.</strong></p>
  <p>
    <a href="https://github.com/Jailbirdss/MiruTL/releases/latest"><img alt="Latest Windows x64 release" src="https://img.shields.io/github/v/release/Jailbirdss/MiruTL?label=Windows%20x64&amp;color=7356C6&amp;style=for-the-badge"></a>
    <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-1988A5?style=for-the-badge&logo=tauri&logoColor=white">
    <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-171717?style=for-the-badge&logo=nextdotjs">
    <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-346D9E?style=for-the-badge&logo=python&logoColor=white">
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-4C956C?style=for-the-badge"></a>
  </p>
  <p><a href="#install-on-windows">Install</a> · <a href="#features">Features</a> · <a href="#gallery">Gallery</a> · <a href="#support">Support</a></p>
</div>

## Overview

MiruTL Studio is a Windows desktop editor for translating manga, manhwa, and manhua. It detects text and speech bubbles, reads them with OCR, cleans the original lettering, and places translated text back into the comic. You can review every page and adjust its lettering before exporting.

Detection, OCR, inpainting, and typesetting run on your computer. When you select a hosted translation service, MiruTL sends the recognized text and translation instructions to that service using your API key.

## Features

| Feature | What you can do |
| --- | --- |
| **Local detection and OCR** | Find bubbles and text regions, including vertical Japanese text, and read Japanese, Korean, and Chinese. |
| **Translation providers** | Use OpenRouter, OpenAI, Anthropic, Google Gemini, or a custom OpenAI-compatible endpoint. Test the selected model before translating. MiruTL retries temporary provider errors up to twice before you can retry the page manually. |
| **Compare slider** | Slide between the aligned original and translated page to review lettering placement and cleaned artwork. |
| **Bubble editor** | Edit wording, font, size, color, rotation, and position for individual bubbles. |
| **Artwork restoration** | Recover original artwork with the restore brush or paint over leftover text with a custom color. |
| **Batch and export** | Paste a page or import images, ZIP, and CBZ archives. Reorder pages, export images, PDF, ZIP, or CBZ, and save editable work as a `.mirutl` project. |
| **Translation history** | Browse recent jobs by thumbnail and resume at the first unfinished page. The panel shows four recent jobs by default and has a configurable display limit. |
| **Language and onboarding** | Follow the interactive Studio walkthrough or the illustrated OpenRouter guide. The interface follows the device language for Indonesian and English, with English as the fallback. |

## Gallery

### Compare original and translated pages

<img src="assets/readme/compare.webp" width="960" alt="Light-theme Compare view with the original and translated comic aligned at the slider">

| Bubble editor | Artwork restoration |
| --- | --- |
| <img src="assets/readme/editor.webp" width="470" alt="Light-theme bubble editor with editable text and fonts"> | <img src="assets/readme/restore.webp" width="470" alt="Light-theme artwork restoration view with painting, erase, and pan tools"> |

### First-run OpenRouter guide

<img src="assets/readme/guide.webp" width="960" alt="Light-theme illustrated OpenRouter API key guide">

### Batch import

<img src="assets/readme/import.webp" width="960" alt="Light-theme batch import with single-image, bulk, and ZIP modes and source and target language controls">

### Provider settings

<img src="assets/readme/provider.webp" width="960" alt="Light-theme API settings with a provider selector, blank access key and model fields, and a Test key button">

### Export

<img src="assets/readme/export.webp" width="960" alt="Light-theme export menu showing image download, PDF export, and editable project options">

## Install on Windows

1. Download the [latest Windows x64 installer](https://github.com/Jailbirdss/MiruTL/releases/latest) and run it. It installs a bundled Python CPU runtime and downloads OCR, detection, and inpainting models during setup.
2. Keep the connection open until setup finishes. A fresh setup downloads about 1 GB of models in addition to the installer. Rerunning setup reuses verified model files and resumes interrupted downloads where supported.
3. Open MiruTL Studio. Follow the first-run guide or reopen it from **Settings**, under **API Key**. With OpenRouter, you can start with the [`openrouter/free` model](https://openrouter.ai/openrouter/free). Free providers apply usage limits.
4. Choose source and target languages, then add a comic page, a batch, or a ZIP or CBZ archive. Select the source language manually when you already know it, especially on pages with sparse or mixed text.
5. Review the page in **Compare** or **Bubbles & Edit**, then export it.

For a custom provider, enter the OpenAI-compatible API base ending in `/v1` or the full chat completions URL. Use the provider's model ID and leave the access key blank if your local endpoint allows it. Custom glossary entries start empty while the translation engine still uses its bundled glossary. MiruTL stores its local models and working files in `%LOCALAPPDATA%\com.mirutl.studio`.

To update an installed copy, select **Check for updates** in **Release notes**. **Install updates automatically when available** is off by default. If you enable it, MiruTL waits for active translation to finish. Starting with v0.1.7, MiruTL shows download progress and installation stages for updates it installs.

Starting with v0.1.9, MiruTL can download a smaller package when the installed Python runtime and model files match the release. Earlier installations receive the full update once to record the runtime. MiruTL also falls back to the full package if the smaller download fails or its signature cannot be verified.

Starting with v0.1.10, the update dialog shows download speed and estimated time remaining. If the server stops sending data for 75 seconds, MiruTL ends that download attempt. These changes apply to updates started from v0.1.10 or later.

## Support

Share reproducible bugs and feature requests on [GitHub Issues](https://github.com/Jailbirdss/MiruTL/issues) and support the project by [starring MiruTL](https://github.com/Jailbirdss/MiruTL). Supporters in Indonesia can use [Saweria](https://saweria.co/mornyehusband) or [Trakteer](https://trakteer.id/crosselle). [SociaBuzz](https://sociabuzz.com/jailbirds/tribe) supports contributions from Indonesia and abroad.

## License

MiruTL source code is available under the [MIT License](LICENSE). Third-party dependencies, fonts, model weights, and comic artwork shown in screenshots retain their respective terms.
