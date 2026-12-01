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
  assert.match(photoFrameStyles, /background:\s*#fffdfa/);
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

test("Preview placeholders remain fallbacks and Production omits the empty become-member block", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const config = read("config/member-privileges.ts");
  assert.match(pages, /How to become a member: to be supplied by Mezzanail/);
  assert.match(pages, /const previewOrEmpty = \(value: string, placeholder: string\) =>/);
  assert.doesNotMatch(pages, /\[Membership details to be supplied by Mezzanail\]/);
  assert.doesNotMatch(pages, /\[Entry rule to be confirmed by Mezzanail\]/);
  assert.match(pages, /process\.env\.VERCEL_ENV !== "production"/);
  assert.match(pages, /if \(!hasHowItWorksCopy\(copy\)\) return null/);
  assert.match(pages, /const hasHowItWorks = hasHowItWorksCopy\(howItWorksCopy\)/);
  assert.match(pages, /\{hasHowItWorks && <a className=\{styles\.outlineButton\} href="#how-it-works">How it works<\/a>\}/);
  assert.match(pages, /<HowItWorks copy=\{howItWorksCopy\} \/>/);
  assert.match(pages, /\{becomeMemberText && \(/);
  assert.match(pages, /href=\{MEMBER_CENTER_URL\}/);
  assert.match(config, /becomeMemberText: ""/);
  assert.doesNotMatch(config, /becomeMemberText: "[^"]+"/);
});

test("Production-default How it works uses the approved bilingual copy without placeholders", () => {
  const pages = read("components/member-privileges/MemberPrivilegesPages.tsx");
  const config = read("config/member-privileges.ts");
  const howItWorks = config.match(/howItWorks:\s*\{([\s\S]*?)\n  \},\n  becomeMemberText/)?.[1];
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
    title: "Join as a member",
    titleZh: "加入会员",
    text: "Joining Mezzanail as a member automatically enters you into that month's Lucky Draw.",
    textZh: "加入 Mezzanail 会员，即自动参与该月份的幸运抽奖。",
  });
  assert.deepEqual(topUp, {
    title: "Top up your member credits",
    titleZh: "会员充值",
    text: "Topping up your member credits also automatically enters you into that month's Lucky Draw.",
    textZh: "会员充值也会自动参与该月份的幸运抽奖。",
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
  assert.match(pages, /becomeMemberText && \(/);
  assert.match(config, /becomeMemberText: ""/);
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

test("the header inserts Member Privileges after Offers without changing Book now", () => {
  const navigation = read("config/navigation.ts");
  const shell = read("components/official-site.tsx");
  const messages = read("lib/official-i18n.ts");
  assert.ok(navigation.indexOf('href: "/promotion"') < navigation.indexOf('href: "/member-privileges"'));
  assert.ok(navigation.indexOf('href: "/member-privileges"') < navigation.indexOf('href: "/about"'));
  assert.match(navigation, /MEMBER_PRIVILEGES_NEW_BADGE_ENABLED = true/);
  assert.match(shell, /className="official-desktop-nav"/);
  assert.match(shell, /className="official-mobile-drawer"/);
  assert.match(shell, /pathname\.startsWith\("\/member-privileges\/"\)/);
  assert.match(shell, /\{t\.nav\.book\}<ArrowRight size=\{16\}\/>/);
  for (const label of ["Member Privileges", "会员专享", "Keistimewaan Ahli"]) {
    assert.ok(messages.includes(label));
  }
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

test("the footer Explore list adds Member Privileges immediately after Offers", () => {
  const shell = read("components/official-site.tsx");
  const footer = shell.slice(shell.indexOf("function SiteFooter()"), shell.indexOf("function MobileNav()"));
  const offersIndex = footer.indexOf('<Link href="/promotion">{t.nav.promo}</Link>');
  const privilegesIndex = footer.indexOf('<Link href="/member-privileges">{t.nav.memberPrivileges}</Link>');
  const membershipIndex = footer.indexOf("<NavigationLink href={MEMBER_CENTER_URL}>");
  assert.ok(offersIndex >= 0 && offersIndex < privilegesIndex && privilegesIndex < membershipIndex);
});
