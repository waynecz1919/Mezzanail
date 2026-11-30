import Link from "next/link";
import { TicketIllustration } from "@/components/member-privileges/TicketIllustration";
import styles from "@/components/member-privileges/member-privileges.module.css";
import { getLuckyDrawStatusLabel } from "@/config/member-privileges";

export function MemberPrivilegesShortcut() {
  return (
    <section className={styles.shortcutSection} aria-labelledby="member-privileges-shortcut-title">
      <div className={styles.shell}>
        <div className={styles.shortcutCard}>
          <div className={styles.shortcutContent}>
            <p className={styles.shortcutEyebrow}>New · For Mezzanail members</p>
            <h2 id="member-privileges-shortcut-title">Member Privileges</h2>
            <p className={styles.shortcutChinese} lang="zh">会员专享</p>
            <p className={styles.shortcutDescription}>
              Including our Lucky Draw: see the next draw and the winners of every past round.
            </p>
            <div className={styles.shortcutActions}>
              <Link className={styles.shortcutButton} href="/member-privileges">
                See Member Privileges
              </Link>
              <span className={styles.shortcutStatus}>{getLuckyDrawStatusLabel()}</span>
            </div>
          </div>
          <TicketIllustration className={styles.shortcutTicket} />
        </div>
      </div>
    </section>
  );
}
