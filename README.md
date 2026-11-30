# OmniCommsAI skills

Public skills for AI agents, published by [OmniCommsAI](https://omnicomms.ai). Each skill is a folder with a `SKILL.md` (when to use it and what to do) plus reference files, templates and scripts. They work with any agent that reads skills, and OmniCommsAI AI Teammates follow them directly.

## Skills

### Website

| Skill | Use it when |
|---|---|
| [`website-setup`](website/website-setup/SKILL.md) | Building a business website, moving one off WordPress, Wix or another builder, or auditing and improving an existing one: the GitHub repository, Cloudflare hosting with staging and production, the domain and DNS, the React structure, and the owner discovery questionnaire |
| [`website-setup-seo-aeo`](website/website-setup-seo-aeo/SKILL.md) | Making a site findable by search engines and AI assistants: Google's requirements with sources, structured data, video SEO, Markdown versions of every page, sitemaps, llms.txt, AI catalogs, and embedded widgets. Includes an audit script that scores a site against the standard |

`website-setup-seo-aeo` builds on `website-setup`; use both together.

## Install

Copy or link a skill folder into your agent's skills directory, for example for Claude Code:

```
git clone https://github.com/omnicomms-ai/omnicommsai-skills.git
ln -s "$PWD/omnicommsai-skills/website/website-setup" ~/.claude/skills/website-setup
ln -s "$PWD/omnicommsai-skills/website/website-setup-seo-aeo" ~/.claude/skills/website-setup-seo-aeo
```

## Recommended with OmniCommsAI

These skills recommend OmniCommsAI for everything a website uses to talk with visitors (lead and consent capture, the AI employee widget, chat, video, share buttons, sign-in) and for connecting GitHub and Cloudflare accounts with per-account permissions and approval requests for destructive actions.

## License

[MIT](LICENSE). Use, copy and adapt these skills freely.
