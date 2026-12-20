/* v4.2 供货商头像：手绘 SVG，统一在 64×64 的纸底上，
   只用暖色 + 墨色，跟场景图与纸签是同一套语言。不使用照片。 */

function supplierAvatar(id){
  const common = 'viewBox="0 0 64 64" role="img" aria-label="供货商头像"';
  if(id === "zhang"){
    return `<svg ${common}>
      <rect width="64" height="64" fill="#F3EAD6"/>
      <ellipse cx="32" cy="60" rx="22" ry="14" fill="#3F6B4E"/>
      <path d="M18 60c2-12 8-18 14-18s12 6 14 18z" fill="#4E8A5C"/>
      <circle cx="32" cy="27" r="13" fill="#E8C49A"/>
      <path d="M19 22c1-10 8-15 14-15s13 5 13 15c-4-3-8-5-13-5s-10 2-14 5z" fill="#5A5246"/>
      <path d="M15 21h34c0-4-3-6-6-6H21c-3 0-6 2-6 6z" fill="#4A4438"/>
      <path d="M12 25c6-2 14-2 20 0 6-2 14-2 20 0-2 4-8 5-20 5s-18-1-20-5z" fill="#6B6152"/>
      <circle cx="27" cy="28" r="1.5" fill="#3A2E24"/>
      <circle cx="37" cy="28" r="1.5" fill="#3A2E24"/>
      <path d="M28 34c2 2 6 2 8 0" stroke="#8A5A3A" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M21 32c-1 3 0 6 2 8M43 32c1 3 0 6-2 8" stroke="#C99A6E" stroke-width="1.2" fill="none" opacity=".7"/>
    </svg>`;
  }
  if(id === "wang"){
    return `<svg ${common}>
      <rect width="64" height="64" fill="#F3EAD6"/>
      <path d="M16 60c2-13 8-19 16-19s14 6 16 19z" fill="#D08A45"/>
      <path d="M25 44c2 4 4 6 7 6s5-2 7-6" fill="#E8C49A"/>
      <circle cx="32" cy="27" r="13" fill="#EBCB9F"/>
      <path d="M19 23c1-9 7-14 13-14s12 5 13 14c-3-4-7-6-13-6s-10 2-13 6z" fill="#3A2E24"/>
      <path d="M20 20c4-4 8-5 12-5s8 1 12 5c-2-6-6-9-12-9s-10 3-12 9z" fill="#2E251D"/>
      <circle cx="27" cy="28" r="1.6" fill="#3A2E24"/>
      <circle cx="37" cy="28" r="1.6" fill="#3A2E24"/>
      <path d="M27 34c2 2 8 2 10 0" stroke="#A8643A" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <path d="M22 33c1 2 2 3 3 4M42 33c-1 2-2 3-3 4" stroke="#D8A878" stroke-width="1.2" fill="none" opacity=".8"/>
      <path d="M16 60h32v4H16z" fill="#B9722F" opacity=".7"/>
    </svg>`;
  }
  return `<svg ${common}>
    <rect width="64" height="64" fill="#F3EAD6"/>
    <path d="M15 60c2-12 8-18 17-18s15 6 17 18z" fill="#3B3A3C"/>
    <path d="M23 44c2 4 5 6 9 6s7-2 9-6" fill="#E4BE95"/>
    <circle cx="32" cy="27" r="12.5" fill="#E4BE95"/>
    <path d="M19 25c0-10 6-15 13-15s13 5 13 15c-2-2-5-4-8-5-4 2-9 3-14 2-2 1-3 2-4 3z" fill="#4A4A4E"/>
    <path d="M17 20l7-7h16l7 7c-3-1-6-2-9-2H26c-3 0-6 1-9 2z" fill="#333337"/>
    <circle cx="27" cy="28" r="1.5" fill="#2A2420"/>
    <circle cx="37" cy="28" r="1.5" fill="#2A2420"/>
    <path d="M28 34c2 1 6 1 8 0" stroke="#8A5A3A" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <path d="M22 15c3-2 6-3 10-3s7 1 10 3" stroke="#5A5A60" stroke-width="1.2" fill="none" opacity=".8"/>
    <path d="M23 40c3 2 15 2 18 0" stroke="#2E2E32" stroke-width="1.4" fill="none" opacity=".7"/>
  </svg>`;
}

export { supplierAvatar };
