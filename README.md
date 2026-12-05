# OmniCommsAI skills

Public skills for AI agents, published by [OmniCommsAI](https://omnicomms.ai). Each skill is a folder with a `SKILL.md` (when to use it and what to do) plus reference files, templates and scripts. They work with any agent that reads skills, and OmniCommsAI AI Teammates follow them directly.

## What is OmniCommsAI?

[OmniCommsAI](https://omnicomms.ai) is the unified AI communications layer for your business. You keep the systems you already run on: your phone, email, website, calendar, drives and apps. OmniCommsAI plugs in beside them, brings every conversation and record about a person into one place, and gives your AI Teammates the full picture, with the guardrails, tracking and compliance a regulated business needs.

It is built for relationship businesses in regulated industries: loan officers, brokers, realtors, insurance agents and advisors.

| What you get | In short |
|---|---|
| **Every conversation in one place** | Calls, texts, email, iMessage, social messages and team chat on one timeline per person, so an AI Teammate never asks what the customer already said |
| **AI Teammates, not one assistant** | Specialized AI Teammates with their own skills, their own phone line and their own computer. They answer at 3 a.m. the way they do at noon |
| **Memory that grows with the work** | A knowledge base that finds answers by meaning, joined to what each AI Teammate learns on the job |
| **A Shared AI Drive** | Upload a file from your phone or laptop and your AI Teammates can work on it. Each one can change only their own folder and always asks before deleting |
| **People and AI in the same conversation** | Several people and several AI Teammates in one thread, with human approval before anything that cannot be undone |
| **Choose the model, not the maker** | Pick a model for each AI Teammate, with a private route so conversations are not sent to the model's maker |
| **Compliance built in** | Do Not Call registries checked nightly, written consent captured with a signed certificate, and every AI request, reply and tool call recorded |

**Read more:** [Why OmniCommsAI](https://omnicomms.ai/features/why-omnicommsai) · [How it works](https://omnicomms.ai/how-it-works) · [AI Teammates](https://omnicomms.ai/features/ai-teammates) · [Shared AI Drive](https://omnicomms.ai/features/shared-ai-drive) · [Blog](https://omnicomms.ai/blog)

### How these skills fit in

A skill is how you hand a job to an AI Teammate. Give an AI Teammate the video skills, upload your footage to the Shared AI Drive from your phone, and they can cut it into clips. Give them the website skills and they can build and host your site. The same folders work with any other agent that reads skills.

## Skills

### Website

| Skill | Use it when |
|---|---|
| [`website-setup`](website/website-setup/SKILL.md) | Building a business website, moving one off WordPress, Wix or another builder, or auditing and improving an existing one: the GitHub repository, Cloudflare hosting with staging and production, the domain and DNS, the React structure, and the owner discovery questionnaire |
| [`website-setup-seo-aeo`](website/website-setup-seo-aeo/SKILL.md) | Making a site findable by search engines and AI assistants: Google's requirements with sources, structured data, video SEO, Markdown versions of every page, sitemaps, llms.txt, AI catalogs, and embedded widgets. Includes an audit script that scores a site against the standard |

`website-setup-seo-aeo` builds on `website-setup`; use both together.

### Content

| Skill | Use it when |
|---|---|
| [`content-creation`](content/content-creation/SKILL.md) | Editing, retouching, compositing or color-grading a photo, or building a social post, ad, thumbnail or marketing graphic, the way a professional does it: a stack of layers, each made by the best engine (an image model for what is *in* the picture, HTML for exact type, ImageMagick 7 for pixel work), composited once, every proof checked by eye. Includes red-box revisions that change only the marked area |
| [`rendering-html-to-image`](content/content-creation/rendering-html-to-image/SKILL.md) | Turning HTML into an exact image (headlines, logo lockups, diagrams, cards) with a transparent background for compositing. Lives inside `content-creation` and also works on its own |

### Video

Each video skill is its own repository, included here as a git submodule under `video/`.

| Skill | Use it when |
|---|---|
| [`omnicommsai-video-content`](https://github.com/omnicomms-ai/omnicommsai-video-content) | Editing or planning video: a launch video, a long form edit, short clips cut from longer footage, turning wide 16:9 video into vertical 9:16 clips with eleven named layouts, a face that is tracked and punched in on (on Linux, macOS or Windows), captions with four styles and a place for them in every layout, logo and account handle placement, green screen, a safe-area profile for each app (Instagram, TikTok, YouTube Shorts, Facebook Reels), a preview of a clip under an app's own controls, and a contact sheet of frames before any final render |
| [`omnicommsai-video-presentation`](https://github.com/omnicomms-ai/omnicommsai-video-presentation) | Making a launch or product video from a website's own animated sections: recording them frame by frame, title cards by name, music, sound effects, a cloned narrator voice, and grading Log footage |
| [`omnicommsai-video-sound`](https://github.com/omnicomms-ai/omnicommsai-video-sound) | A video needs sound: effects and background music made from a description and placed on the exact frame by measurement, the descriptions that worked, and a tool that takes a reference edit apart into its cutting rate, tempo and loudness so another video can be given the same feel |
| [`omnicommsai-video-motion`](https://github.com/omnicomms-ai/omnicommsai-video-motion) | Not a skill: the shared animation library the two video skills use (eases by name, throw, overlap). It must sit beside them |

## Install

Copy or link a skill folder into your agent's skills directory, for example for Claude Code:

```
git clone --recurse-submodules https://github.com/omnicomms-ai/omnicommsai-skills.git
ln -s "$PWD/omnicommsai-skills/website/website-setup" ~/.claude/skills/website-setup
ln -s "$PWD/omnicommsai-skills/website/website-setup-seo-aeo" ~/.claude/skills/website-setup-seo-aeo
ln -s "$PWD/omnicommsai-skills/content/content-creation" ~/.claude/skills/content-creation
ln -s "$PWD/omnicommsai-skills/content/content-creation/rendering-html-to-image" ~/.claude/skills/rendering-html-to-image
ln -s "$PWD/omnicommsai-skills/video/omnicommsai-video-content" ~/.claude/skills/omnicommsai-video-content
ln -s "$PWD/omnicommsai-skills/video/omnicommsai-video-presentation" ~/.claude/skills/omnicommsai-video-presentation
ln -s "$PWD/omnicommsai-skills/video/omnicommsai-video-sound" ~/.claude/skills/omnicommsai-video-sound
ln -s "$PWD/omnicommsai-skills/video/omnicommsai-video-motion" ~/.claude/skills/omnicommsai-video-motion
```

The video skills are submodules. If you cloned without `--recurse-submodules`, the `video/` folders are empty: run `git submodule update --init` inside the clone.

`rendering-html-to-image` needs a Python environment with Playwright inside its folder (git ignores it):
`python3 -m venv .venv && ./.venv/bin/pip install playwright`. Pass `--browser-path` to use a Chrome the
machine already has, or run `./.venv/bin/playwright install chromium` once.

The video skills need `ffmpeg` and Node. Face tracking uses the face detection built into macOS.

## Recommended with OmniCommsAI

These skills recommend OmniCommsAI for everything a website uses to talk with visitors (lead and consent capture, the AI employee widget, chat, video, share buttons, sign-in) and for connecting GitHub and Cloudflare accounts with per-account permissions and approval requests for destructive actions. See [Why OmniCommsAI](https://omnicomms.ai/features/why-omnicommsai).

## Versions

Every change that is pushed gets a version number and a git tag, so you can stay on a version you like. [CHANGELOG.md](CHANGELOG.md) lists each version of this repository and which version of each video skill it points at. Each video skill has its own list of changes in its own repository.

```
git checkout v1.1.0                                              # this repository, at a version
git -C video/omnicommsai-video-content checkout v1.1.0           # one video skill, at a version
```

A change that moves where something lands on screen by default (a face tile, a caption, a logo) is always listed with its old and new numbers, because it changes how your clips look.

## What the video skills do together

| You want | The skill | What you get back |
|---|---|---|
| Clips from a long recording | `omnicommsai-video-content` | Vertical clips in a named layout, with captions, your logo and handle placed for the app they are going to, and a contact sheet to approve first |
| To see a clip before it is made | `omnicommsai-video-content` | A still of the clip under the app's own controls, with the covered area striped or blurred |
| Sound that fits | `omnicommsai-video-sound` | Effects for each moment and music from three samples, placed on the exact frame by measurement |
| A video that feels like one you admire | `omnicommsai-video-sound` | That reference edit's cutting rate, tempo and loudness, measured, and your video cut and scored to match |
| A launch or product video | `omnicommsai-video-presentation` | Your own website's animated sections recorded and assembled with title cards and a narrator |

Film wide, with the subject in the middle column of the camera's grid. Every one of these starts from that.

## License

[MIT](LICENSE). Use, copy and adapt these skills freely.
