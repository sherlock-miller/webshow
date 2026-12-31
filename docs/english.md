# Webshow · Take a walk through the independent web

[Browse the directory](https://sherlock-miller.github.io/webshow/library/) · [Explore the first collection](https://sherlock-miller.github.io/webshow/) · [Suggest a site](https://github.com/sherlock-miller/webshow/issues/1) · [Help curate the next issue](https://github.com/sherlock-miller/webshow/issues/5) · [Contribute code](https://github.com/sherlock-miller/webshow/issues/4)

[Start browsing one site at a time](https://sherlock-miller.github.io/webshow/library/#flow=1). Swipe up to move on or down to revisit a site. On a computer, use the mouse wheel or arrow keys. The feed uses local likes, bookmarks and recent opens. Turn personalization off or clear your preferences under **偏好设置**. Only opening a link loads the original website.

In the [public directory](https://sherlock-miller.github.io/webshow/library/#lang=en), choose **英文** under **全部语言** to see websites tagged as offering English. Some sites open in another language and have their own language menu. For a mix of languages, keep **全部语言** and choose **优先英文** under **连续逛 → 偏好设置 → 推荐语言**. The automatic setting starts with your browser language and adapts to your likes, bookmarks and recent visits.

Choose **大陆直连** under **不限网络** for entries that returned a usable page on the first check from mainland China. **直连不稳** means a retry succeeded. **代理可达** means a proxy check succeeded after two direct connection failures. **待确认** covers missing, inconclusive or expired results. Checks expire after 30 days. Availability varies by network and may differ for interactive features. Keep **不限网络** to see all sites.

How far would you have to scroll to reach Earth if the Moon were a single pixel? [Start at the Sun](https://sherlock-miller.github.io/webshow/#work-moon). Each card offers a small thing to try, credits the creator and leads directly to the original site. The collection is in Chinese. Look for **打开原站 ↗** to visit a site or **下一个 →** to move on.

As AI makes it easier to turn a single idea into a working page, who will find it a month after launch? We want to help readers discover things they would never have thought to search for. If they bookmark the creator’s URL and go back directly, that counts as a win.

## What would you let a visitor try first?

We want browsing the web to feel as effortless as swiping through short videos, with one extra freedom. You get to decide what happens next. Imagine spotting a 3D reconstruction of a bookshop and dragging the view to peek behind a shelf.

Today, visitors open the original site to interact. A public link and one thing to try are enough to suggest your work. We're exploring an optional, lightweight page that creators could offer for a single interaction right in the feed. There's no release date. [Share a sketch, a prototype of your own work, or a maintenance concern in #6](https://github.com/sherlock-miller/webshow/issues/6).

## Help us make the next collection

Our next theme is **a diagram you wish you could drag in a textbook**. Share a public URL, say what you changed and what happened, and tell us if you made it. Or try someone else’s recommendation on your phone and tell us where you got stuck. Replies in English are welcome.

The public edition is a static site. Open [showcase/index.html](../showcase/index.html) locally to work on the cards. For browser tests use Node.js 24, run `npm ci`, `npx playwright install chromium` and `node --test test/showcase.test.mjs`. The invitation-only server and local teaching demos are separate. Never expose the demo server to the internet.

## For creators and partners

Listings are free. We write original notes and draw our own covers. An editorial recommendation does not imply affiliation, permission to reuse the linked work, or a creator account on Webshow. [Request a correction or removal](https://github.com/sherlock-miller/webshow/issues/new?template=entry.yml) with just the title and requested action. Please leave private information out of public issues.

Run a course, an indie web community or a creator tool? [Propose a small pilot](https://github.com/sherlock-miller/webshow/issues/new?template=cooperate.yml). We want to learn whether people complete a task on the original site and return for another discovery a week later. We have no verified retention figures yet.

[MIT license for project code](../LICENSE) · [中文](../README.md)
