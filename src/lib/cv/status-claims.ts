/*
 * Statements about a person's legal status or a protected title. A career fact cannot prove them, and a wrong one can
 * cost someone a job or a visa. The app never writes or carries one over by itself. The person can still type it.
 */
const LEGAL =
  /\b(citizen(s|ship)?|nationality|national of|permanent resident|residency|passport|visas?|work(ing)? permits?|work authori[sz]ation|authori[sz]ed to work|(right|rights|eligible|eligibility|entitled|allowed|permitted|able) to (live and )?work|work rights|sponsor(s|ed|ship|ing)?|warga negara|kewarganegaraan|izin (kerja|tinggal)|paspor|hak (untuk )?bekerja)\b/i;
const CLEARANCE = /\b(security|government|sc|dv|nato)[- ]clear(ance|ed)\b|\bclearance\b/i;
const TITLE = /\b(chartered|certified public accountant|licen[sc]ed|licen[sc]e to|registered (nurse|engineer|accountant|architect)|admitted to the bar|barrister|solicitor|notary|CPA|CFA|ACCA|akuntan publik|advokat)\b/i;

export const claimsStatus = (text: string): boolean => LEGAL.test(text) || CLEARANCE.test(text) || TITLE.test(text);
