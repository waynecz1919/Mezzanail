import Link from "next/link";
import Image from "next/image";
import { OfficialFrame } from "@/components/official-site";
import styles from "@/components/member-privileges/member-privileges.module.css";
import {
  getLuckyDrawStatusLabel,
  luckyDrawStatus,
  memberPrivilegeCopy,
  memberPrivileges,
} from "@/config/member-privileges";
import { luckyDrawRounds, type LuckyDrawRound } from "@/content/lucky-draw/rounds";
import { getWhatsappUrl, siteConfig } from "@/lib/site";

const isPreviewBuild = process.env.VERCEL_ENV !== "production";
const luckyDrawHeroImage = {
  src: "/lucky-draw/7th-anniversary-2026/hero-prizes.webp",
  roundAlt: "Illustration of the Round 1 prizes in front of the Mezzanail Nail Studio sign. The actual prize models are listed on this page.",
  hubAlt: "Illustration of the Round 1 prizes in front of the Mezzanail Nail Studio sign. The actual prize models are shown on the winners page.",
  width: 1280,
  height: 1280,
};

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <OfficialFrame publicSite>
      <div className={styles.page}>{children}</div>
    </OfficialFrame>
  );
}

function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      {items.map((item, index) => (
        <span className={styles.breadcrumbItem} key={`${item.label}-${index}`}>
          {index > 0 && <span aria-hidden="true">/</span>}
          {item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

function MemberStatusChip() {
  return <span className={styles.statusChip}>{getLuckyDrawStatusLabel()}</span>;
}

function LuckyDrawHeroPhoto({ compact = false, winnersPageHref }: { compact?: boolean; winnersPageHref?: string }) {
  return (
    <figure className={`${styles.luckyDrawHeroPhoto}${compact ? ` ${styles.luckyDrawHeroPhotoCompact}` : ""}`}>
      <div className={styles.luckyDrawHeroFrame}>
        <Image
          src={luckyDrawHeroImage.src}
          alt={compact ? luckyDrawHeroImage.roundAlt : luckyDrawHeroImage.hubAlt}
          width={luckyDrawHeroImage.width}
          height={luckyDrawHeroImage.height}
          sizes="(max-width: 640px) calc(100vw - 28px), (max-width: 899px) calc(100vw - 40px), 45vw"
          quality={80}
          priority
          className={styles.luckyDrawHeroImage}
        />
      </div>
      <figcaption className={styles.luckyDrawHeroCaption}>
        {compact ? (
          <>
            <span>Illustration only. Actual prize models are listed below.</span>
            <span lang="zh">图片仅供示意，实际奖品型号以下方列出为准。</span>
          </>
        ) : winnersPageHref ? (
          <>
            <span>Illustration only. Actual prize models are shown on the <Link href={winnersPageHref}>winners page</Link>.</span>
            <span lang="zh">图片仅供示意，实际奖品型号请见<Link href={winnersPageHref}>得奖名单页</Link>。</span>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function MemberPrivilegesLanding() {
  const joinWhatsappUrl = getWhatsappUrl(
    "en",
    "membership",
    "Hi Mezzanail, I'd like to become a member.",
  );

  return (
    <PageShell>
      <section className={styles.hero}>
        <div className={styles.shell}>
          <p className={styles.eyebrow}>For Mezzanail members</p>
          <h1 className={styles.display}>Member Privileges</h1>
          <p className={styles.chineseLine}>会员专享</p>
          <p className={styles.lede}>Everything that comes with being a Mezzanail member, in one place.</p>
        </div>
      </section>

      <section className={styles.section} aria-label="Member privileges">
        <div className={styles.shell}>
          <div className={styles.privilegeGrid}>
            {memberPrivileges.map((privilege) => (
              <article className={styles.privilegeCard} key={privilege.slug}>
                <div className={styles.privilegeCardContent}>
                  <span className={styles.membersOnly}>Members only</span>
                  <h2>{privilege.title}</h2>
                  <p className={styles.cardChinese}>{privilege.titleZh}</p>
                  <p className={styles.cardDescription}>{privilege.description}</p>
                  <MemberStatusChip />
                </div>
                <Link className={styles.goldButton} href={privilege.href}>
                  Enter Lucky Draw
                </Link>
              </article>
            ))}
          </div>
          <div className={styles.dashedNote}>More member privileges will appear here.</div>
        </div>
      </section>

      <section className={styles.joinSection}>
        <div className={`${styles.shell} ${styles.joinCard}`}>
          <div>
            <h2>Not a member yet?</h2>
            <p className={styles.cardChinese} lang="zh">还不是会员？</p>
            <p>Message us on WhatsApp to join.</p>
            <p className={styles.cardChinese} lang="zh">请通过 WhatsApp 联系我们加入。</p>
          </div>
          <a className={styles.darkButton} href={joinWhatsappUrl} target="_blank" rel="noopener noreferrer">
            <span className={styles.joinButtonText}>
              <span>Join via WhatsApp</span>
              <span lang="zh">WhatsApp 加入</span>
            </span>
          </a>
        </div>
      </section>
    </PageShell>
  );
}

function NextDrawCard() {
  const statusText = getLuckyDrawStatusLabel();
  const detailText = [luckyDrawStatus.dateText, luckyDrawStatus.oneLine].filter(Boolean).join(" · ");
  return (
    <div className={styles.nextDrawCard}>
      <div>
        <p className={styles.cardKicker}>Next draw</p>
        <p className={styles.cardChinese}>下一次抽奖</p>
      </div>
      <div className={styles.nextDrawDetails}>
        <span className={styles.statusChip}>{statusText}</span>
        {detailText && <p>{detailText}</p>}
      </div>
    </div>
  );
}

type HowItWorksStepCopy = { title: string; titleZh: string; text: string; textZh: string };
type HowItWorksCopy = { join: HowItWorksStepCopy; topUp: HowItWorksStepCopy };

const previewOrEmpty = (value: string, placeholder: string) =>
  value || (isPreviewBuild ? `[${placeholder}]` : "");

function getHowItWorksCopy(): HowItWorksCopy {
  const copy = memberPrivilegeCopy.howItWorks;
  return {
    join: {
      title: previewOrEmpty(copy.join.title, "Membership step title to be supplied by Mezzanail"),
      titleZh: previewOrEmpty(copy.join.titleZh, "会员步骤标题待 Mezzanail 提供"),
      text: previewOrEmpty(copy.join.text, "Membership details to be supplied by Mezzanail"),
      textZh: previewOrEmpty(copy.join.textZh, "会员详情待 Mezzanail 提供"),
    },
    topUp: {
      title: previewOrEmpty(copy.topUp.title, "Top-up step title to be supplied by Mezzanail"),
      titleZh: previewOrEmpty(copy.topUp.titleZh, "充值步骤标题待 Mezzanail 提供"),
      text: previewOrEmpty(copy.topUp.text, "Entry rule to be confirmed by Mezzanail"),
      textZh: previewOrEmpty(copy.topUp.textZh, "参与规则待 Mezzanail 确认"),
    },
  };
}

function hasHowItWorksCopy(copy: HowItWorksCopy) {
  return [
    copy.join.title,
    copy.join.titleZh,
    copy.join.text,
    copy.join.textZh,
    copy.topUp.title,
    copy.topUp.titleZh,
    copy.topUp.text,
    copy.topUp.textZh,
  ].every(Boolean);
}

function HowItWorks({ copy }: { copy: HowItWorksCopy }) {
  if (!hasHowItWorksCopy(copy)) return null;

  return (
    <section id="how-it-works" className={styles.section} aria-labelledby="how-title">
      <div className={styles.shell}>
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>How it works</p>
          <h2 id="how-title">How it works</h2>
          <p className={styles.chineseLine}>怎么参加</p>
        </div>
        <div className={styles.stepGrid}>
          <article className={styles.stepCard}>
            <span>01</span>
            <h3>{copy.join.title}</h3>
            <p className={styles.cardChinese} lang="zh">{copy.join.titleZh}</p>
            <p>{copy.join.text}</p>
            <p className={styles.cardChinese} lang="zh">{copy.join.textZh}</p>
          </article>
          <article className={styles.stepCard}>
            <span>02</span>
            <h3>{copy.topUp.title}</h3>
            <p className={styles.cardChinese} lang="zh">{copy.topUp.titleZh}</p>
            <p>{copy.topUp.text}</p>
            <p className={styles.cardChinese} lang="zh">{copy.topUp.textZh}</p>
          </article>
          <article className={styles.stepCard}>
            <span>03</span>
            <h3>We draw, then announce</h3>
            <p>Winners are notified personally and listed on this page.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

function RoundCard({ round }: { round: (typeof luckyDrawRounds)[number] }) {
  const winnerCount = round.groups.reduce((total, group) => total + group.winners.length, 0);
  return (
    <article className={styles.roundCard}>
      <div className={styles.roundCardHeader}>
        <span className={styles.completedChip}>Completed</span>
        <span className={styles.roundCount}>{winnerCount} winners</span>
      </div>
      <h3>{round.title.en}</h3>
      <p className={styles.cardChinese}>{round.title.zh}</p>
      <dl className={styles.roundFacts}>
        <div><dt>Campaign period</dt><dd>{round.campaignPeriodText}</dd></div>
        <div><dt>Draw dates</dt><dd>{round.drawDatesText}</dd></div>
      </dl>
      <div className={styles.prizeChips}>
        {round.groups.map((group) => <span key={group.title}>{group.title}</span>)}
      </div>
      <Link className={styles.outlineButton} href={`/member-privileges/lucky-draw/${round.slug}`}>
        See winners
      </Link>
    </article>
  );
}

export function LuckyDrawHub() {
  const latestRound = luckyDrawRounds[0];
  const howItWorksCopy = getHowItWorksCopy();
  const hasHowItWorks = hasHowItWorksCopy(howItWorksCopy);

  return (
    <PageShell>
      <section className={styles.hero}>
        <div className={`${styles.shell} ${styles.luckyDrawHeroLayout}`}>
          <div className={styles.luckyDrawHeroCopy}>
            <Breadcrumbs items={[
              { label: "Member Privileges", href: "/member-privileges" },
              { label: "Lucky Draw" },
            ]} />
            <p className={styles.eyebrow}>A Mezzanail Member Privilege</p>
            <h1 className={styles.display}>Lucky Draw</h1>
            <p className={styles.chineseLine}>幸运抽奖</p>
            <p className={styles.lede}>Every draw, every winner, listed here for everyone to see.</p>
            <div className={styles.heroActions}>
              {latestRound && <Link className={styles.goldButton} href={`/member-privileges/lucky-draw/${latestRound.slug}`}>See latest winners</Link>}
              {hasHowItWorks && <a className={styles.outlineButton} href="#how-it-works">How it works</a>}
            </div>
          </div>
          {latestRound && <LuckyDrawHeroPhoto winnersPageHref={`/member-privileges/lucky-draw/${latestRound.slug}`} />}
        </div>
      </section>

      <section className={styles.section} aria-label="Next draw">
        <div className={styles.shell}><NextDrawCard /></div>
      </section>

      <HowItWorks copy={howItWorksCopy} />

      <section className={styles.section} aria-labelledby="past-draws-title">
        <div className={styles.shell}>
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>Past draws</p>
            <h2 id="past-draws-title">Past draws</h2>
            <p className={styles.chineseLine}>往期抽奖</p>
          </div>
          <div className={styles.roundGrid}>
            {luckyDrawRounds.map((round) => <RoundCard round={round} key={round.slug} />)}
          </div>
          <div className={styles.dashedNote}>Future rounds will appear here, newest first.</div>
        </div>
      </section>

      <section className={styles.privacySection}>
        <div className={`${styles.shell} ${styles.privacyCard}`}>
          <p>Winners are notified personally by Mezzanail. Names are partly hidden to protect privacy.</p>
          <p lang="zh">得奖者由 Mezzanail 个别通知。为保护隐私，名字只显示一部分。</p>
        </div>
      </section>
    </PageShell>
  );
}

type RoundData = LuckyDrawRound;

function RoundWinnerGroups({ round, showPhone = true }: { round: RoundData; showPhone?: boolean }) {
  return (
    <div className={styles.winnerGroups}>
      {round.groups.map((group) => (
        <section className={styles.winnerGroup} key={group.title} aria-labelledby={`group-${group.title.replace(/\W+/g, "-").toLowerCase()}`}>
          <div className={styles.winnerGroupHeading}>
            <h2 id={`group-${group.title.replace(/\W+/g, "-").toLowerCase()}`}>{group.title}</h2>
            {"titleZh" in group && group.titleZh && <span lang="zh">{group.titleZh}</span>}
            <small>{group.winners.length} {group.winners.length === 1 ? "winner" : "winners"}</small>
          </div>
          {group.presentation && (
            <div className={group.presentation === "featured-prize" ? styles.featuredPrizeCards : styles.productPrizeCards}>
              {group.winners.map((winner) => (
                <article
                  className={styles.productPrizeCard}
                  data-featured={group.presentation === "featured-prize"}
                  data-has-photo={Boolean(winner.prizeImage)}
                  key={winner.name + winner.phoneLast4}
                >
                  {winner.prizeImage ? (
                    <div className={styles.prizeImageFrame}>
                      <Image
                        src={winner.prizeImage.src}
                        alt={winner.prizeImage.alt}
                        width={winner.prizeImage.width}
                        height={winner.prizeImage.height}
                        sizes={group.presentation === "featured-prize"
                          ? "(max-width: 640px) 100vw, 42vw"
                          : "(max-width: 640px) 100vw, 34vw"}
                        className={styles.prizeImage}
                        loading="lazy"
                      />
                    </div>
                  ) : isPreviewBuild ? (
                    <div className={styles.prizePhotoPlaceholder}>Photo to be added</div>
                  ) : null}
                  <div className={styles.productPrizeDetails}>
                    <h3 className={styles.productPrizeTitle}>{"prize" in winner && winner.prize ? winner.prize : group.title}</h3>
                    <strong>{winner.name}</strong>
                    {showPhone && <small>Phone ****{winner.phoneLast4}</small>}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!group.presentation && (
            <div className={styles.tableWrap}>
            <table className={styles.winnerTable}>
              <thead><tr><th scope="col">Prize</th><th scope="col">Winner</th>{showPhone && <th scope="col">Phone</th>}</tr></thead>
              <tbody>
                {group.winners.map((winner) => (
                  <tr key={`${winner.name}-${winner.phoneLast4}`}>
                    <th scope="row">{"prize" in winner && winner.prize ? winner.prize : group.title}</th>
                    <td>{winner.name}</td>
                    {showPhone && <td>****{winner.phoneLast4}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {!group.presentation && (
            <div className={styles.winnerCards}>
            {group.winners.map((winner) => (
              <article className={styles.winnerCard} key={`${winner.name}-${winner.phoneLast4}`}>
                <span className={styles.winnerPrize}>{"prize" in winner && winner.prize ? winner.prize : group.title}</span>
                <strong>{winner.name}</strong>
                {showPhone && <small>Phone ****{winner.phoneLast4}</small>}
              </article>
            ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export function LuckyDrawRoundPage({ round }: { round: RoundData }) {
  return (
    <PageShell>
      <section className={styles.hero}>
        <div className={`${styles.shell} ${styles.luckyDrawHeroLayout} ${styles.luckyDrawHeroLayoutCompact}`}>
          <div className={styles.luckyDrawHeroCopy}>
            <Breadcrumbs items={[
              { label: "Member Privileges", href: "/member-privileges" },
              { label: "Lucky Draw", href: "/member-privileges/lucky-draw" },
              { label: round.title.en },
            ]} />
            <p className={styles.eyebrow}>Lucky Draw</p>
            <h1 className={styles.display}>{round.headline.en}</h1>
            <p className={styles.chineseLine}>{round.headline.zh}</p>
            {round.intro && <p className={styles.lede}>{round.intro}</p>}
            {round.introZh && <p className={styles.chineseLine} lang="zh">{round.introZh}</p>}
            <div className={styles.summaryGrid}>
              <div><span>Campaign period</span><strong>{round.campaignPeriodText}</strong></div>
              <div><span>Draws completed</span><strong>{round.drawDatesText}</strong></div>
              <div><span>Winners</span><strong>{round.winnerCount}</strong></div>
            </div>
          </div>
          <LuckyDrawHeroPhoto compact />
        </div>
      </section>

      <section className={styles.section} aria-label="Lucky Draw winners">
        <div className={styles.shell}><RoundWinnerGroups round={round} showPhone /></div>
      </section>

      <section className={styles.privacySection}>
        <div className={`${styles.shell} ${styles.privacyCard}`}>
          <div>
            <p>Names are partly hidden to protect privacy.</p>
            <p lang="zh">为保护隐私，名字只显示一部分。</p>
          </div>
          <div className={styles.whatsappCta}>
            <p>Questions about the Lucky Draw? Message us on WhatsApp.</p>
            <a className={styles.darkButton} href={siteConfig.whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
      </section>

      <div className={styles.footerRow}>
        <div className={styles.shell}>
          <Link href="/member-privileges/lucky-draw">← Back to Lucky Draw</Link>
          <span>Last updated {round.lastUpdated}</span>
        </div>
      </div>
    </PageShell>
  );
}
