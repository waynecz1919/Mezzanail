export function TicketIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 300 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      focusable="false"
    >
      <path
        d="M34 35C34 26.163 41.163 19 50 19H250C258.837 19 266 26.163 266 35V71C251.641 71 240 82.641 240 97C240 111.359 251.641 123 266 123V185C266 193.837 258.837 201 250 201H50C41.163 201 34 193.837 34 185V123C48.359 123 60 111.359 60 97C60 82.641 48.359 71 34 71V35Z"
        fill="#2A2624"
        stroke="#B8893B"
        strokeWidth="2"
      />
      <path d="M84 40V180" stroke="#E7C27A" strokeWidth="2" strokeDasharray="4 8" />
      <circle cx="84" cy="38" r="7" fill="#FAF6F0" />
      <circle cx="84" cy="182" r="7" fill="#FAF6F0" />
      <text x="108" y="88" fill="#FAF6F0" fontFamily="Georgia, serif" fontSize="27">
        Lucky Draw
      </text>
      <text x="110" y="119" fill="#E7C27A" fontFamily="Arial, sans-serif" fontSize="10" letterSpacing="2.5">
        MEMBER PRIVILEGE
      </text>
      <path d="M111 145H218" stroke="#E7C27A" strokeWidth="1" opacity=".7" />
      <circle cx="220" cy="145" r="3" fill="#E7C27A" />
    </svg>
  );
}
