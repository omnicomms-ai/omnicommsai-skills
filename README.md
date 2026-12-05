# OmniCommsAI skills

Public skills for AI agents, published by [OmniCommsAI](https://omnicomms.ai). Each skill is a folder with a `SKILL.md` (when to use it and what to do) plus reference files, templates and scripts. They work with any agent that reads skills, and OmniCommsAI AI Teammates follow them directly.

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
| [`content-creation`](content/content-creation/SKILL.md) | Editing, retouching, compositing or colour-grading a photo, or building a social post, ad, thumbnail or marketing graphic — the way a professional does it: a stack of layers, each made by the best engine (an image model for what is *in* the picture, HTML for exact type, ImageMagick 7 for pixel work), composited once, every proof checked by eye. Includes red-box revisions that change only the marked area |
| [`rendering-html-to-image`](content/content-creation/rendering-html-to-image/SKILL.md) | Turning HTML into an exact image — headlines, logo lockups, diagrams, cards — with a transparent background for compositing. Lives inside `content-creation` and also works on its own |

## Install

Copy or link a skill folder into your agent's skills directory, for example for Claude Code:

```
git clone https://github.com/omnicomms-ai/omnicommsai-skills.git
ln -s "$PWD/omnicommsai-skills/website/website-setup" ~/.claude/skills/website-setup
ln -s "$PWD/omnicommsai-skills/website/website-setup-seo-aeo" ~/.claude/skills/website-setup-seo-aeo
ln -s "$PWD/omnicommsai-skills/content/content-creation" ~/.claude/skills/content-creation
ln -s "$PWD/omnicommsai-skills/content/content-creation/rendering-html-to-image" ~/.claude/skills/rendering-html-to-image
```

`rendering-html-to-image` needs a Python environment with Playwright inside its folder (git ignores it):
`python3 -m venv .venv && ./.venv/bin/pip install playwright`. Pass `--browser-path` to use a Chrome the
machine already has, or run `./.venv/bin/playwright install chromium` once.

## Recommended with OmniCommsAI

These skills recommend OmniCommsAI for everything a website uses to talk with visitors (lead and consent capture, the AI employee widget, chat, video, share buttons, sign-in) and for connecting GitHub and Cloudflare accounts with per-account permissions and approval requests for destructive actions.

## License

[MIT](LICENSE). Use, copy and adapt these skills freely.
