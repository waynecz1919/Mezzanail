import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const roundIndex = read("content/lucky-draw/rounds/index.ts");
const roundJsonFiles = readdirSync("content/lucky-draw/rounds").filter((file) => file.endsWith(".json"));
const roundFiles = [...roundIndex.matchAll(/from "\.\/([^\"]+\.json)"/g)].map((match) => match[1]);
const rounds = roundFiles.map((file) => JSON.parse(read(`content/lucky-draw/rounds/${file}`)));
const allRoundJson = roundJsonFiles.map((file) => JSON.parse(read(`content/lucky-draw/rounds/${file}`)));

function assertRoundPrivacyAndCount(round) {
  const slugs = new Set();
  assert.ok(round.slug && !slugs.has(round.slug));
  slugs.add(round.slug);
  const winners = round.groups.flatMap((group) => group.winners);
  assert.equal(winners.length, round.winnerCount);
  for (const winner of winners) {
    assert.match(winner.phoneLast4, /^\d{0,4}$/, "phone data may contain at most four digits");
    const words = winner.name.trim().split(/\s+/);
    assert.ok(words.length > 0);
    for (const word of words.slice(1)) {
      assert.match(word, /\*/, `every name word after the first must be masked: ${word}`);
    }
  }
}

test("all indexed round data is masked and winner counts match prize groups", () => {
  assert.ok(roundFiles.length > 0);
  assert.equal(new Set(rounds.map(({ slug }) => slug)).size, rounds.length);
  for (const round of rounds) {
    assertRoundPrivacyAndCount(round);
    for (const group of round.groups.filter(({ title }) => title.startsWith("Bonus Credits"))) {
      assert.equal("titleZh" in group, false);
    }
  }
});

test("all round JSON contains no TODO markers", () => {
  for (const file of roundJsonFiles) {
    assert.doesNotMatch(read(`content/lucky-draw/rounds/${file}`), /TODO/);
  }
});

test("all configured prize photos exist locally, have alt text, and stay below 300 KB", () => {
  const prizeImages = allRoundJson.flatMap((round) =>
    round.groups.flatMap((group) =>
      group.winners.flatMap((winner) => winner.prizeImage ? [winner.prizeImage] : []),
    ),
  );

  assert.ok(prizeImages.length > 0);
  for (const image of prizeImages) {
    assert.ok(image.src.startsWith("/"), "prize images must use local public paths");
    const relativePath = image.src.replace(/^\/+/, "");
    assert.ok(!relativePath.split(/[\\/]/).includes(".."), "prize image paths must stay under public");
    assert.ok(existsSync(resolve("public", relativePath)), `missing prize image: ${image.src}`);
    assert.ok(image.alt.trim().length > 0, "every prize image needs alt text");
    assert.ok(Number.isInteger(image.width) && image.width > 0);
    assert.ok(Number.isInteger(image.height) && image.height > 0);
    assert.ok(statSync(resolve("public", relativePath)).size <= 300 * 1024);
  }
});

test("a fake fixture round passes the same privacy and winner-count assertions", () => {
  const fixtureRound = {
    slug: "fixture-only-round",
    winnerCount: 1,
    groups: [{ winners: [{ name: "Sample T***", phoneLast4: "0000" }] }],
  };
  assertRoundPrivacyAndCount(fixtureRound);
});

test("the public round page renders semantic prize, winner and optional phone columns", () => {
  const page = read("components/member-privileges/MemberPrivilegesPages.tsx");
  assert.match(page, /<table className=\{styles\.winnerTable\}>/);
  assert.match(page, /<th scope="col">Prize<\/th><th scope="col">Winner<\/th>/);
  assert.match(page, /showPhone && <th scope="col">Phone<\/th>/);
  assert.match(page, /function RoundWinnerGroups\(\{ round, showPhone = true \}/);
  assert.match(page, /Phone \*\*\*\*/);
  assert.match(page, /import Image from "next\/image"/);
  assert.match(page, /loading="lazy"/);
  assert.match(page, /Photo to be added/);
  assert.match(page, /!group\.presentation/);
});

test("Grand Jackpot and Big Prizes use photo cards while credits keep existing tables", () => {
  const round = allRoundJson.find(({ slug }) => slug === "7th-anniversary-2026");
  const roundRoute = read("app/member-privileges/lucky-draw/[slug]/page.tsx");
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const styles = read("components/member-privileges/member-privileges.module.css");
  const grandJackpot = round.groups.find(({ title }) => title === "Grand Jackpot");
  assert.equal(grandJackpot.presentation, "featured-prize");
  assert.equal(grandJackpot.winners[0].prize, "Dyson Supersonic™ Travel hair dryer");
  assert.equal(grandJackpot.winners[0].prizeImage.alt, "Dyson Supersonic Travel hair dryer");
  assert.equal(round.groups.find(({ title }) => title === "Big Prizes").presentation, "product-grid");
  assert.ok(round.groups.filter(({ title }) => title.startsWith("Bonus Credits")).every(({ presentation }) => presentation === undefined));
  assert.match(roundRoute, /title: \{ absolute: "7th Anniversary Lucky Draw Winners \| Mezzanail Nail Studio" \}/);
  assert.match(roundRoute, /const grandJackpotImage = round\.groups/);
  assert.match(roundRoute, /if \(!grandJackpotImage\) return metadata/);
  assert.match(roundRoute, /images: \[\{[\s\S]*url: grandJackpotImage\.src/);
  assert.match(pages, /roundAlt: "Illustration of the Round 1 prizes in front of the Mezzanail Nail Studio sign\. The actual prize models are listed on this page\."/);
  assert.match(pages, /hubAlt: "Illustration of the Round 1 prizes in front of the Mezzanail Nail Studio sign\. The actual prize models are shown on the winners page\."/);
  assert.match(pages, /Illustration only\. Actual prize models are shown on the <Link href=\{winnersPageHref\}>winners page<\/Link>\./);
  assert.match(pages, /图片仅供示意，实际奖品型号请见<Link href=\{winnersPageHref\}>得奖名单页<\/Link>。/);
  assert.match(pages, /<LuckyDrawHeroPhoto winnersPageHref=\{`\/member-privileges\/lucky-draw\/\$\{latestRound\.slug\}`\} \/>/);
  assert.match(pages, /Illustration only\. Actual prize models are listed below\./);
  assert.match(pages, /图片仅供示意，实际奖品型号以下方列出为准。/);
  assert.match(styles, /\.luckyDrawHeroCaption a\s*\{[^}]*text-decoration:\s*underline;/s);
});

test("product prize photos stay contained in even tiles and featured photos keep their source scale", () => {
  const styles = read("components/member-privileges/member-privileges.module.css");
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const desktopStyles = styles.split("@media (min-width: 700px)")[1]?.split("@media (min-width: 900px)")[0] ?? "";
  const photoFrameStyles = styles.split(".prizeImageFrame {")[1]?.split("}")[0] ?? "";
  const imageStyles = styles.split(".prizeImage {")[1]?.split("}")[0] ?? "";
  const featuredFrameStyles = styles.split(".productPrizeCard[data-featured=\"true\"][data-has-photo=\"true\"] .prizeImageFrame {")[1]?.split("}")[0] ?? "";

  assert.match(photoFrameStyles, /aspect-ratio:\s*4\s*\/\s*3/);
  assert.match(photoFrameStyles, /padding:\s*14px/);
  assert.match(photoFrameStyles, /background:\s*#fff(?:;|\s)/);
  assert.match(imageStyles, /width:\s*auto/);
  assert.match(imageStyles, /height:\s*auto/);
  assert.match(imageStyles, /max-width:\s*100%/);
  assert.match(imageStyles, /object-fit:\s*contain/);
  assert.match(featuredFrameStyles, /width:\s*min\(100%,\s*360px\)/);
  assert.match(featuredFrameStyles, /aspect-ratio:\s*auto/);
  assert.match(desktopStyles, /grid-template-columns:\s*minmax\(0,\s*360px\)\s+minmax\(0,\s*1fr\)/);
  assert.match(pages, /<h3 className=\{styles\.productPrizeTitle\}>/);
});

test("the routes are static, canonical, listed in the sitemap and contain no API fetches", () => {
  const landingRoute = read("app/member-privileges/page.tsx");
  const hubRoute = read("app/member-privileges/lucky-draw/page.tsx");
  const roundRoute = read("app/member-privileges/lucky-draw/[slug]/page.tsx");
  const sitemap = read("app/sitemap.ts");
  const metadataHelper = read("lib/metadata.ts");
  const pageComponents = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const ticket = read("components/member-privileges/TicketIllustration.tsx");
  const allPages = `${landingRoute}\n${hubRoute}\n${roundRoute}\n${sitemap}\n${metadataHelper}\n${pageComponents}\n${ticket}`;

  for (const path of [
    "/member-privileges",
    "/member-privileges/lucky-draw",
    "/member-privileges/lucky-draw/${round.slug}",
  ]) assert.ok(allPages.includes(path));
  assert.match(roundRoute, /generateStaticParams/);
  assert.match(roundRoute, /dynamicParams = false/);
  assert.match(allPages, /alternates: \{ canonical/);
  assert.doesNotMatch(allPages, /fetch\s*\(|\/api\/|DATABASE_URL|@\/lib\/db/);
});

test("the member join block always uses bilingual WhatsApp copy and no membership-center CTA", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const config = read("config/member-privileges.ts");
  assert.match(pages, /const previewOrEmpty = \(value: string, placeholder: string\) =>/);
  assert.doesNotMatch(pages, /\[Membership details to be supplied by Mezzanail\]/);
  assert.doesNotMatch(pages, /\[Entry rule to be confirmed by Mezzanail\]/);
  assert.match(pages, /process\.env\.VERCEL_ENV !== "production"/);
  assert.match(pages, /if \(!hasHowItWorksCopy\(copy\)\) return null/);
  assert.match(pages, /const hasHowItWorks = hasHowItWorksCopy\(howItWorksCopy\)/);
  assert.match(pages, /\{hasHowItWorks && <a className=\{styles\.outlineButton\} href="#how-it-works">How it works<\/a>\}/);
  assert.match(pages, /<HowItWorks copy=\{howItWorksCopy\} \/>/);
  assert.match(pages, /<section className=\{styles\.joinSection\}>/);
  assert.match(pages, /<h2>Not a member yet\?<\/h2>/);
  assert.match(pages, /还不是会员？/);
  assert.match(pages, /Message us on WhatsApp to join\./);
  assert.match(pages, /请通过 WhatsApp 联系我们加入。/);
  assert.match(pages, /Join via WhatsApp/);
  assert.match(pages, /WhatsApp 加入/);
  assert.match(pages, /href=\{joinWhatsappUrl\} target="_blank" rel="noopener noreferrer"/);
  assert.match(pages, /getWhatsappUrl\(\s*"en",\s*"membership",\s*"Hi Mezzanail, I'd like to become a member\."/);
  assert.doesNotMatch(pages, /MEMBER_CENTER_URL|Become a member|How to become a member: to be supplied by Mezzanail/);
  assert.doesNotMatch(config, /becomeMemberText/);
});

test("member join WhatsApp href uses the configured WhatsApp destination and exact prefilled message", () => {
  const site = read("lib/site.ts");
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const baseUrl = site.match(/whatsappUrl:\s*"([^"]+)"/)?.[1];
  assert.ok(baseUrl, "the shared WhatsApp URL must remain in site config");
  assert.match(site, /message(?:: string)? = siteConfig\.whatsappMessages\[context\]\[locale\]/);
  assert.match(site, /siteConfig\.whatsappUrl[\s\S]*encodeURIComponent\(message\)/);
  assert.match(pages, /getWhatsappUrl\([\s\S]*"Hi Mezzanail, I'd like to become a member\."/);
  assert.doesNotMatch(pages, /https:\/\/api\.whatsapp\.com|phone=\d{8,}/);
  assert.ok(baseUrl.startsWith("https://"));
});

test("Production-default How it works uses the approved bilingual copy without placeholders", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const config = read("config/member-privileges.ts");
  const howItWorks = config.match(/howItWorks:\s*\{([\s\S]*?)\r?\n  \},\r?\n};/)?.[1];
  assert.ok(howItWorks, "memberPrivilegeCopy.howItWorks must be configured");

  const readStep = (name) => {
    const block = howItWorks.match(new RegExp(`${name}: \\{([\\s\\S]*?)\\n    \\}`))?.[1];
    assert.ok(block, `${name} copy must be configured`);
    return Object.fromEntries(
      [...block.matchAll(/^\s*(title|titleZh|text|textZh): "([^"]*)",?$/gm)]
        .map(([, key, value]) => [key, value]),
    );
  };
  const join = readStep("join");
  const topUp = readStep("topUp");
  assert.deepEqual(join, {
    title: "New members",
    titleZh: "新会员",
    text: "Every new member is automatically entered into that month's Lucky Draw.",
    textZh: "每位新会员加入后，自动参与该月份的幸运抽奖。",
  });
  assert.deepEqual(topUp, {
    title: "Every top-up counts",
    titleZh: "每次充值",
    text: "Every time you top up your member credits, you are automatically entered into that month's Lucky Draw.",
    textZh: "每次会员充值，都会自动参与该月份的幸运抽奖。",
  });

  const productionCopy = [...Object.values(join), ...Object.values(topUp)].map((value) => value || "");
  assert.ok(productionCopy.every(Boolean));
  assert.doesNotMatch(productionCopy.join("\n"), /\[[^\]]+\]/);
  assert.match(pages, /<h3>\{copy\.join\.title\}<\/h3>/);
  assert.match(pages, /<p className=\{styles\.cardChinese\} lang="zh">\{copy\.join\.titleZh\}<\/p>/);
  assert.match(pages, /<p>\{copy\.join\.text\}<\/p>/);
  assert.match(pages, /<p className=\{styles\.cardChinese\} lang="zh">\{copy\.join\.textZh\}<\/p>/);
  assert.match(pages, /<h3>\{copy\.topUp\.title\}<\/h3>/);
  assert.match(pages, /<p>\{copy\.topUp\.text\}<\/p>/);
  assert.match(pages, /<p className=\{styles\.cardChinese\} lang="zh">\{copy\.topUp\.textZh\}<\/p>/);
  assert.match(pages, /<h3>We draw, then announce<\/h3>/);
  assert.match(config, /return "Next draw details coming soon"/);
  assert.match(pages, /We draw, then announce/);
  assert.doesNotMatch(config, /monthly/i);
});

test("production-default Member Privileges build output has no bracketed placeholder text", (t) => {
  const appRoot = resolve(".next/server/app");
  if (!existsSync(appRoot)) {
    t.skip("run the production build first to inspect rendered HTML");
    return;
  }

  const collectFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? collectFiles(path) : [path];
  });
  const htmlFiles = collectFiles(appRoot).filter((path) => {
    const relativePath = path.slice(appRoot.length).replaceAll("\\", "/");
    return path.endsWith(".html") && /(?:^|\/)member-privileges(?:\/|\.html$)/.test(relativePath);
  });
  if (htmlFiles.length === 0) {
    t.skip("the production build has no static Member Privileges HTML output");
    return;
  }

  const placeholderText = /\[[^\]]*(?:to be supplied|to be confirmed|membership details|entry rule|待[^\]]*(?:提供|确认))[^\]]*\]/iu;
  const builtPages = htmlFiles.map((path) => [path, read(path)]);
  assert.ok(builtPages.length >= 3, "the landing page, hub, and round should be statically rendered");
  for (const [path, html] of builtPages) {
    assert.doesNotMatch(html, placeholderText, `bracketed placeholder rendered in ${path}`);
  }

  const landingHtml = builtPages.find(([path]) => /member-privileges\.html$/.test(path))?.[1];
  assert.ok(landingHtml, "production Member Privileges landing HTML must be present");
  assert.match(landingHtml, /Not a member yet\?/);
  assert.match(landingHtml, /Join via WhatsApp/);

  const joinLabelIndex = landingHtml.indexOf("Join via WhatsApp");
  const anchorStart = landingHtml.lastIndexOf("<a ", joinLabelIndex);
  const anchorEnd = landingHtml.indexOf("</a>", joinLabelIndex);
  const joinAnchor = landingHtml.slice(anchorStart, anchorEnd + 4);
  const builtHref = joinAnchor.match(/href="([^"]+)"/)?.[1]
    ?.replaceAll("&amp;", "&")
    .replaceAll("&#x27;", "'");
  const configUrl = read("lib/site.ts").match(/whatsappUrl:\s*"([^"]+)"/)?.[1];
  assert.ok(builtHref && configUrl, "rendered join button and configured WhatsApp URL must exist");
  const actual = new URL(builtHref);
  const configured = new URL(configUrl);
  assert.equal(actual.origin, configured.origin);
  assert.equal(actual.pathname, configured.pathname);
  assert.equal(actual.searchParams.get("phone"), configured.searchParams.get("phone"));
  assert.equal(actual.searchParams.get("text"), "Hi Mezzanail, I'd like to become a member.");
});

test("round intro copy is optional data instead of anniversary-specific page text", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const roundIndexSource = read("content/lucky-draw/rounds/index.ts");
  const firstRound = rounds[0];
  assert.equal(firstRound.intro, "Thank you to everyone who joined our 7th Anniversary celebration.");
  assert.equal(firstRound.introZh, undefined);
  assert.match(pages, /round\.intro && <p className=\{styles\.lede\}>\{round\.intro\}<\/p>/);
  assert.match(pages, /round\.introZh &&/);
  assert.doesNotMatch(pages, /Thank you to everyone who joined our 7th Anniversary celebration\./);
  assert.match(roundIndexSource, /intro\?: string/);
  assert.match(roundIndexSource, /introZh\?: string/);
});

test("Lucky Draw landing card spans one full desktop column and stacks on phones", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const styles = read("components/member-privileges/member-privileges.module.css");
  const desktopStyles = styles.split("@media (min-width: 700px)")[1]?.split("@media (min-width: 900px)")[0] ?? "";
  const mobileStyles = styles.split("@media (max-width: 640px)")[1] ?? "";
  assert.match(pages, /className=\{styles\.privilegeCardContent\}/);
  assert.match(pages, /<MemberStatusChip \/>/);
  assert.match(desktopStyles, /\.privilegeGrid\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\);/);
  assert.match(desktopStyles, /\.privilegeCard\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto;/s);
  assert.match(mobileStyles, /\.privilegeCard \.goldButton\s*\{\s*width: 100%;/);
});

test("the header places Member Privileges after Membership without changing Book now", () => {
  const navigation = read("config/navigation.ts");
  const shell = read("components/official-site.tsx");
  const messages = read("lib/official-i18n.ts");
  assert.ok(navigation.indexOf('labelKey: "rewards"') < navigation.indexOf('href: "/member-privileges"'));
  assert.ok(navigation.indexOf('href: "/member-privileges"') < navigation.indexOf('href: "/promotion"'));
  assert.ok(navigation.indexOf('href: "/promotion"') < navigation.indexOf('href: "/about"'));
  assert.match(navigation, /MEMBER_PRIVILEGES_NEW_BADGE_ENABLED = true/);
  assert.match(shell, /className="official-desktop-nav"/);
  assert.match(shell, /className="official-mobile-drawer"/);
  assert.match(shell, /pathname\.startsWith\("\/member-privileges\/"\)/);
  assert.match(shell, /\{t\.nav\.book\}<ArrowRight size=\{16\}\/>/);
  for (const label of ["Member Privileges", "会员专享", "Keistimewaan Ahli"]) {
    assert.ok(messages.includes(label));
  }
});

test("How it works uses three equal cards on wide screens and keeps tablet layout", () => {
  const styles = read("components/member-privileges/member-privileges.module.css");
  const tabletStyles = styles.split("@media (min-width: 700px)")[1]?.split("@media (min-width: 900px)")[0] ?? "";
  const wideStyles = styles.split("@media (min-width: 1024px)")[1]?.split("@media (max-width: 640px)")[0] ?? "";
  assert.match(tabletStyles, /\.stepGrid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
  assert.match(wideStyles, /\.stepGrid\s*\{\s*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/);
});

test("the homepage shortcut appears once after MembershipBanner and before the studio section", () => {
  const shell = read("components/official-site.tsx");
  const shortcut = read("components/home/MemberPrivilegesShortcut.tsx");
  const membershipIndex = shell.indexOf("<MembershipBanner");
  const shortcutIndex = shell.indexOf("<MemberPrivilegesShortcut");
  const studioIndex = shell.indexOf("<StudioLocationBooking");
  assert.ok(membershipIndex >= 0 && membershipIndex < shortcutIndex && shortcutIndex < studioIndex);
  assert.equal((shell.match(/<MemberPrivilegesShortcut\s*\/>/g) ?? []).length, 1);
  for (const copy of [
    "New · For Mezzanail members",
    "Member Privileges",
    "会员专享",
    "Including our Lucky Draw: see the next draw and the winners of every past round.",
    "See Member Privileges",
  ]) assert.ok(shortcut.includes(copy));
  assert.match(shortcut, /getLuckyDrawStatusLabel\(\)/);
  assert.match(shortcut, /TicketIllustration/);
});

test("the footer Explore list places Member Privileges immediately after Membership", () => {
  const shell = read("components/official-site.tsx");
  const footer = shell.slice(shell.indexOf("function SiteFooter()"), shell.indexOf("function MobileNav()"));
  const membershipIndex = footer.indexOf("<NavigationLink href={MEMBER_CENTER_URL}>");
  const privilegesIndex = footer.indexOf('<Link href="/member-privileges">{t.nav.memberPrivileges}</Link>');
  const careerIndex = footer.indexOf('<Link href="/job">{t.nav.jobs}</Link>');
  assert.ok(membershipIndex >= 0 && membershipIndex < privilegesIndex && privilegesIndex < careerIndex);
  assert.ok(footer.indexOf('<Link href="/promotion">{t.nav.promo}</Link>') < membershipIndex);
});
