/*! Letters from EMS Allure by Sheldon B. Michaels, after Allura by Rob Leuschke (TypeSETit). SIL Open Font License 1.1, see OFL.txt. */
// Letters as the way a pen takes, not as outlines: every stroke is one line, in the order a hand writes it. The numbers
// are rounded and packed: two signs for the width of a letter, then its strokes with a space between them. A stroke
// starts at a place, and each pair of signs after that is a step from there.

export interface Point {
  readonly x: number;
  readonly y: number;
}
/** A word as strokes, in thousandths of the size of the letters. The line it stands on is 0, up is less. */
export interface Written {
  readonly width: number;
  readonly strokes: readonly (readonly Point[])[];
}

const SIGNS = "#%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~";
const UNIT = 6.3;
const SPACE = 378;
/** Written differently, read the same. */
const SAME: Readonly<Record<string, string>> = {
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  "×": "x",
  ß: "ss",
};
/** Marks over and under a letter, around the middle of the letter: where they stand from its top or its foot. */
const MARKS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "\u0300": [[-40, -170, 70, -90]],
  "\u0301": [[90, -170, -30, -90]],
  "\u0302": [[-90, -80, 20, -170, 90, -80]],
  "\u0303": [[-120, -90, -80, -130, -20, -125, 40, -100, 100, -95, 140, -130]],
  "\u0306": [[-90, -160, -50, -95, 40, -90, 110, -160]],
  "\u0307": [[10, -130, -4, -105]],
  "\u0308": [
    [-70, -130, -84, -105],
    [90, -130, 76, -105],
  ],
  "\u030a": [[10, -170, -40, -130, 0, -90, 45, -130, 10, -170]],
  "\u030b": [
    [20, -170, -60, -90],
    [150, -170, 60, -90],
  ],
  "\u030c": [[-90, -165, -10, -85, 100, -165]],
  "\u0327": [[0, 10, -10, 60, 35, 100, 0, 160, -70, 170]],
  "\u0328": [[60, 0, 10, 60, 30, 130, 90, 130]],
};

const LETTERS: Readonly<Record<string, string>> = {
  "!": "%5bkKE>*E8 WQLM",
  '"': "%,RfP; XfL:",
  "#": "'?anC*B+C* lnC*D+C* RcyPxPyP OVyPyOyP",
  $: "&2^a_XTZLXIS@O<IBEJGOIOHi2SHLJELHPFQKP bkKK5#A4A3",
  "%": "&+VjFNFEOBVIXPVWUWOXMSKRYKhPYTDA?8?77& [WHDNDVHVOXVUWP^JTFOHJ",
  "&": "'/ikJNJFLJOI fiLXGT?MBJKBRBWCYD=M>M?CI@TBYEbLcRbS_VX[UZQYMVMX ndOLIJ;C@HAHHCOITH",
  "'": "#?RfP:",
  "(": "%Cel.>7:D;G5N:R=SD",
  ")": "&6^l[;N0E/=8>A@G@J",
  "*": "'%XiRN[4[4 ci:5:4 gb-O,O",
  "+": "&HSXwQxP bbA/A.",
  ",": "#ESQSJKJD>",
  "-": "%BUXvR",
  ".": "#HTQOM",
  "/": "&.dk=7=8;3?5",
  "0": "&=chLT@OHK>EFEGCI<O?U?ZH]K]RbWaaWbUcO_K]FWGUFRDO",
  "1": "%8Ubb_XYVYSO@,?,I>NE OOZTYO[P[N",
  "2": "&CVdRSOT_Z]SaQaLWISCJCCA>BBF@EEJKLHJLLGKOSSUUQZOYJVKbIbNXSWUQT",
  "3": "&>XdS^ZW]R[P]LVFPDKIIIIKDLBMHLLQOS[NcLWKTHPBLEFEDGCJ:LCPITJWPURS",
  "4": "&-XNVdWjar]m:=:?:BDFIFWSUR_O[N[M[O]SUTSS",
  "5": "&:[iB8F?XU_TZP[LYISFODKDEBBG@I@MDODQGRKWNVQS ZihRhP]N",
  "6": "&4feSZJWCQ=K<ADAF<K;P@WE[K[OYSZYWXSaLZFVDPEMHI",
  "7": "&#SeV^YUbPfM[NWNVR2192><E>MN",
  "8": "&2_k>HCCPCSFZKYO[KWCNBIG?DAGBNCOFUM[V]a[yg]UWVR[KXFS>N",
  "9": "&4^]IJDMBSIWO_V_ZYXTbQ]KXDPCL=JAE?CCCFFJDNGOEVMTPZ",
  ":": "#KVYPL TQOM",
  ";": "#HVYNL SQRMOLLJDA",
  "<": "%C_g9999ZAUFVD",
  "=": "&;V[qQpQ TTYSmOnO",
  ">": "%GYg[=YE@?;=AB",
  "?": "&.TgSWRR[VYSbOWHTAJBHEEGHJDFJHMK TQLL",
  "@": "':ie@V:H@CEDJENESJVMXQWW^^bdROHAKCOBSJZP]YZbU^QbH_?Y=Q9M9E:>B?G6P=UC^CeIiPjVQOf_[[TXOXOY",
  A: "(-NPUHWI^NdUfbeefi[a[aZ[XYRPB9C,H6N@SCVL^X]ZVX TUP_UX]TZOdLZLgLkL^OSQTS",
  B: "'5R]FVLWS^_[r_tThO^IUHODJIGH9HDMENINcA^CUALAHFCGANEOERKXMWDGHJLSVdfzWbWWXQUN",
  C: "&BZ^eRdZ_]U^LZDT1G;A87E8J8W>eFjQfWc][[",
  D: "((jgBGC?LDD8JBG@IFJPKZN]Q_REh=fHtUf^cbXiMjDa;W-S0J6E>EFAMCVEYK",
  E: "'3khQCBjBX>MCBP?U@UFUGYMOSIR>N3K9>H>V@eEhPnShXc[VZQSNV",
  F: "&7egDNEDI@FAE;G@NGRKWQSTRR R^GWJ[WbaYqVkLdL]O]OTRMPCCLGOG X[JMnSoR",
  G: "'CqjKYGS>O4H;E<@C@HAKARBVD^GbMiUb[d^XWRTYURRIMGAG6H6?5>8?G@MHUO[U]aaf^cYdUTP]R",
  H: "'AZfSQ_WWXUWH= bhG5F5=0?:?GFOCTOR vlCIHCF<H=H;I?QDTKXNYW[[UW PVPdWXiR]MeLlJhL[RRQ",
  I: "&+el@%C1F?FCGLCMBPLSSRVJXNkPkO XbG_S][YdReM[OZK",
  J: "&AjmLLH?E1C0?5DD=E@RL^W_fg_XdXaS_R YbIWN^XYfVeQcLWL",
  K: "'#TfeY]bE4E4F7HCE?DB?DBNGQIX ol1@1789A= Za[-]7_GYQTWMRLS",
  L: "&6XTQOn[kfamQc miJ_DR>IA=E0H8G9I@IEJILM TR<KQTcHl=fCiFkPZWRTOY",
  M: ")2Xf[UUUUVSVSPE4C-B4B;EEELIVRYchjlpndZ]RZKU@L0L;J=SPZcn{Zb[XWMQKRHI=HCH?LDOBUB_Rb^TX",
  N: "'@EMVHXJ^Ra[^g^kXkWeT_O5P5R9Z6XGZMZT^eXhUqPcMYLYVDTISLSL UeRQ^VUTTY UeRQ^VUTTY",
  O: "'3P]QPWjabh]bTbOaL^EU>RDL:H;@=@B@H6N>WEePlXa^b]VZSUOVN",
  P: "&9egEPFIIHMEKFE@G@KCNJMJRJUQUV S^FVKYS^^YaV^TeQmNcHYFQDIBFEBI:H;KBMBQ",
  Q: "'+lm_KVDN7F4>5<@BJ=K;S@XEcOnZj_a]X^V_S_M[GUBO;L>D<AADHFL=HIROSYNaGaDbDfCkJ tFiUVXPSNZ",
  R: "&9dgFQEELEH>A9F>NFRJTRSRPP R^HZM[TYc[bUfRjOcMaEUBKA=B<H<I?N:RNRdBY=d9f?fFdOYUSUPU",
  S: "&DlhUVOVGV8L4FBCNC_HjGaFUFNGJF@C7E/I>RJTM]T[ZWZVbS",
  T: "&,Q_IVM]U^[X]S_RmNlLlNXQIRB=NINFQK fgBMFED;B8F8OIQKURUV",
  U: "&?OdRP^UYVYYRTSOD??+F=L?SAZLaSc^kidh[eVaNYHRHLFKHBI>J9I4L8O?RBRHUMTOTQ",
  V: "&IQcG[S]WUcRcP^OXLRN ]mP<I?ICG<H<LAO@VK^OdZfdhobkY_WYVTVTRO",
  W: "(CQbLWLZTYaWdReNZNSL amL=FA>7A9IDHBNFOHRLTNWO^T_YZXa]^aaeSZPYNXILNEOAN<S<VBXF^IYQWRY_VaR_QYMfJ]DWDRHNKL",
  X: "',QcJULYSZ]V^R[PbNYMSNRN alN<Q7S;W9[AYI[T[YVV olE@;5?:=<>>=B?D:HAQFRKUOR",
  Y: "&8PdPP^U[YXYSRQOF=A6C5MBNCTF[O[Ua^Z[X^]bW_T[UYWSVPDGFFH3E1E-F>F@GCEEAGCLIRJVPXTYZ]a^e[]SiXTO",
  Z: "&8TgPXWWZTePeN^L]KYLWRTRRTIQHKII;>:8?>FECBEIFHGKINLSRQVM]IaDfBfCkO[UT[NSNS X]PNpPpQ",
  "[": "&'gj=R;2:*A6KEfO",
  "\\": "%8Pjd2Z4V=W:",
  "]": "&%bkeNC4</B:A:9P",
  "^": "'*Vkqbb>",
  _: "&EMMwPxPwP",
  "`": "%<ReeE",
  a: "&'dVLHFGDGEMKVP]VeLK??>AAIHVP^^bc[^S]OPL",
  b: "%>MV_[^[a[][]bR^HVAIA=?.F6N:PMQ^]adZ]RTIPHHDIE?BFL8J",
  c: "%3X[QWHQ@I<<KIKEPHRIaNfU]ZVX",
  d: "%8][KXHQ>I>DBAKDPFZJZV_]abb]hegfS[OVFPCJGFD>F?A.G7M>SGVLUQ",
  e: "%3QU_XZVUXMVFP<DHIGEJGNGRH]JgTVUYWUW",
  f: "%1J@YX[u_x^t]hWa_[VSXKL@?6=<DEGIGJ@NPSmOaP",
  g: "%F[^>O;EABIHKFRGVIcW]^^_SRSOC3C3:'GHGJGNGUSaYXa^YVmbc^Z[",
  h: "&-MVkgulbdR_DRCFDCD;B7H9H9_c]baYURSLMFGCJ>SFZOYVZYVX",
  i: "%#MV^XS_?)RDZM]YWXTX TdJI",
  j: "%%MVccVSPL?,@,A5CBEKFQLWSYbbnde__[[[ WdJIRM",
  k: "%5MV][Y] R^]PcZbcY^PYHUAIECD<F?>&I;VV^cac[XWP TYY.Z;aEZOTSOROU",
  l: "%%NVd^hkbjW[LWEPDH?8?1C8L>TEYN[U[[UW",
  m: "&AMV_[TZG8F8Z[fhYXVSSPPKMHA5b^^Y^UHEG9RFXL^W_c",
  n: "&0T]I7H7gk^^YUVRRLE<H@PFTKXPYVYYUW",
  o: "%:V]JUBGDBJDLAZE^S]ZWaPUOULO UUTGTJUPVTY[",
  p: "%5P^G7H8>(G5KL[r]qWKeWeZW_QZHWAKEGFCHGD=",
  q: "&*[]CT9E<=JEPGSIYN^WZ[efbfGMF7E6F7F7M8UG]OTVRbLhJg[O_WYWSW",
  r: "%7MV]cdl>DOKRNpN=9E=QB_QbaUW",
  s: "%,MVYURVTZXZfWVPVMQKMIMM QYSL^GTGOHHFDIGKFONQOUQQ",
  t: "%*MVZWTTX[[eTWJPB2A2LASH[Q_[Z[ Q]rT",
  u: "%KP[HAIAODVK_SY]]aZcSM>3NDNIWIZR_]VY",
  v: "%/MVb_RVNRISJO P]P6JBOCemab^]^XVM",
  w: "&,Q]E?H>NGQIWMXRY[[cUYTOF=MATFWMcYceVbOXLWGQ",
  x: "%IMVcfYQRHQCSBRBZKZSXYY] _]LQ:><?>;B>MJKG",
  y: "%IR[CDJHMFMHRHWMXQbbaeXXUO?0A*C9C=EG?OIWV_b]hbg[gcXX",
  z: "&+PWX[YXZP^K]LYRQSKRIKFF-1EDENMSTSVOXKaF_OZW]^XY",
  "{": "%Ibk:ME@N>IFFMDMYJSFKEGGHAVDULVM",
  "|": "%+TlO)O*O)",
  "}": "&-^k_QUIMEIFIDKFWKYO>HFHLHNBHDA@HMAO",
  "~": "%JUcVVWO[KYKRRRR",
  "¡": "%5SPW^buYi ^jRU",
  "¿": "&.cUOKLLCHEJ>OFVK_T]VYYVVTZXTVQT dkRU",
  "«": "%'Ub=.TDQHRF Zb=.TDQHRF",
  "»": "%)SbTCSGICG@ID XbTCSGICG@ID",
  "€": "&DhgSPQSNYEWAQ:M=EBBF9M<T8ZE^FbMdRaWWTTVOR R^KJhPhP RfKLhPhP",
  "£": "'BbamQmR xmTaLXCTBKBGB>E:G6D.FC@?7KARITRY]V]P_IdEeGbMcSZVUY",
  æ: "&=^U^Yg[IWHW8A8BS9S9{a_g XTTYSVQUB>46BSCS]hYXZYj[YF",
  Æ: ")/R[kSkRiNjMjOjN |fO_RRZZ4L8S9TD= MKPOZp[paf_ead]VbWXLPGM01(X3TCTK^J^JjPbTbSkd",
  ø: "%:V]JUBGDBJDLAZE^S]ZWaPUOULO UUTGTJUPVTY[ Zb8/A<D=",
  Ø: "'3P]QPWjabh]bTbOaL^EU>RDL:H;@=@B@H6N>WEePlXa^b]VZSUOVN oo8/8/4*:,",
  ı: "%#MV^XS_?)RDZM]YWXTX",
  đ: "%8]fhQhQ ][KXHQ>I>DBAKDPFZJZV_]abb]hegfS[OVFPCJGFD>F?A.G7M>SGVLUQ",
  Đ: "(([ZgPgP jgBGC?LDD8JBG@IFJPKZN]Q_REh=fHtUf^cbXiMjDa;W-S0J6E>EFAMCVEYK",
};

const at = (text: string, i: number): number => SIGNS.indexOf(text[i] ?? "");

function letter(sign: string): Written | undefined {
  const text = LETTERS[sign];
  if (!text) return undefined;
  const strokes = text
    .slice(2)
    .split(" ")
    .map((stroke) => {
      let x = 4 * (at(stroke, 0) - 43);
      let y = 4 * (at(stroke, 1) - 43);
      const points: Point[] = [{ x: x * UNIT, y: -y * UNIT }];
      for (let i = 2; i < stroke.length; i += 2) {
        x += at(stroke, i) - 43;
        y += at(stroke, i + 1) - 43;
        points.push({ x: x * UNIT, y: -y * UNIT });
      }
      return points;
    });
  return { width: (40 * at(text, 0) + at(text, 1)) * UNIT, strokes };
}

/** A word or a line as a hand writes it, or null when it has a letter this hand doesn't know, such as an Arabic one. */
export function written(text: string): Written | null {
  let width = 0;
  const strokes: Point[][] = [];
  /** The letter before a mark. */
  let last: { from: number; points: Point[] } = { from: 0, points: [] };
  for (const sign of text.normalize("NFD").replace(/./gu, (each) => SAME[each] ?? each)) {
    const mark = MARKS[sign];
    if (mark) {
      const [xs, ys] = [last.points.map(({ x }) => x), last.points.map(({ y }) => y)];
      const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
      const under = sign === "\u0327" || sign === "\u0328";
      const edge = under ? 0 : Math.min(...ys);
      for (const each of mark)
        strokes.push(
          Array.from({ length: each.length / 2 }, (_, i) => ({
            x: middle + (each[2 * i] ?? 0) + (under ? 0 : -edge * 0.12),
            y: edge + (each[2 * i + 1] ?? 0),
          })),
        );
      continue;
    }
    if (/\s/.test(sign)) {
      width += SPACE;
      continue;
    }
    const one = letter(sign);
    if (!one) return null;
    const moved = one.strokes.map((stroke) => stroke.map(({ x, y }) => ({ x: x + width, y })));
    strokes.push(...moved);
    last = { from: width, points: moved.flat() };
    width += one.width;
  }
  return { width, strokes };
}

/** The four points a curve through `points` needs between point `i` and the next one. */
export function around(points: readonly Point[], i: number): [Point, Point, Point, Point] {
  const point = (k: number): Point => points[Math.max(0, Math.min(points.length - 1, k))] ?? { x: 0, y: 0 };
  return [point(i - 1), point(i), point(i + 1), point(i + 2)];
}
