// Icons and original art. No photographs are copied from the design reference.
const paths = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  compass: "M12 21a9 9 0 100-18 9 9 0 000 18zM15.5 8.5l-2 5-5 2 2-5z",
  mic: "M9 6a3 3 0 016 0v5a3 3 0 01-6 0zM5 11a7 7 0 0014 0M12 18v3",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  pin: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  arrow: "M7 17L17 7M9 7h8v8",
  flag: "M5 21V4h11l-2 4 2 4H5",
  heart: "M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z",
  plus: "M12 5v14M5 12h14",
  check: "M5 13l4 4L19 7",
  lock: "M5 11h14v9H5zM8 11V8a4 4 0 018 0v3",
  camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z",
  link: "M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 31s11-9.5 11-18A11 11 0 105 13c0 8.5 11 18 11 18z" fill="#3a7d55" />
        <path d="M8 17l5-7 3 4 3-5 5 8z" fill="#fff" />
        <circle cx="22" cy="8" r="2.4" fill="#f7d030" />
      </svg>
      waylore
    </span>
  );
}

/** A misty hill-and-glasshouse scene that stands where a photograph would. */
export function Scene() {
  return (
    <svg className="scene" viewBox="0 0 320 380" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of a glasshouse among green hills">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6e7a8" />
          <stop offset="0.55" stopColor="#a9c99a" />
          <stop offset="1" stopColor="#4d7a52" />
        </linearGradient>
      </defs>
      <rect width="320" height="380" fill="url(#sky)" />
      <circle cx="232" cy="82" r="38" fill="#fff3bd" />
      <path d="M0 190q70-70 140-25t180-35v250H0z" fill="#7ea574" opacity=".75" />
      <path d="M0 235q90-50 170-8t150-20v173H0z" fill="#4f7d55" />
      <g fill="#dcebe6" stroke="#2f5b42" strokeWidth="3">
        <path d="M62 272v-42a30 30 0 0160 0v42zM198 272v-42a30 30 0 0160 0v42zM122 272v-70a38 44 0 0176 0v70z" />
      </g>
      <path d="M160 158v-20M92 200v72M228 200v72M160 170v102M122 224h76M62 246h60M198 246h60" stroke="#2f5b42" strokeWidth="2" fill="none" />
      <path d="M0 280q80-24 160-4t160-10v114H0z" fill="#2f5b42" />
      {[18, 42, 270, 296].map((x, i) => (
        <path key={x} d={`M${x} ${262 + (i % 2) * 14}l18 46h-36z`} fill="#1f4330" />
      ))}
    </svg>
  );
}
