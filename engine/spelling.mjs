// spelling.mjs: how English words are said, for speech.mjs, which needs sounds and stress, not letters.
//
//   wordsOf('Final lap!')   // [{ text: 'Final', from: 0, to: 5, phones: [['F', null], ['AY', 1], ...], small, end }, ...]
//   wordsOf('Meet {ZH AA1 N}.')   // braces say how a name is said: ARPAbet, 1 on the stressed vowel
//
// A word is looked up in a list of the common words that spelling rules get wrong, then as one of those with an ending,
// and any other word is read by the rules.
//
// The last rules of the list below are the US Naval Research Laboratory's (Elovitz and others, 1976: a work of the US
// government), as written out in greg-kennedy/p5-NRL-TextToPhoneme (public domain). The rules before them, the rules for
// the stress and the pronunciations in the list are drawn from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015
// Carnegie Mellon University. All rights reserved. Redistribution and use in source and binary forms, with or without
// modification, are permitted provided that the above copyright notice is kept. THIS SOFTWARE IS PROVIDED BY CARNEGIE
// MELLON UNIVERSITY "AS IS" WITHOUT ANY WARRANTY.
import { PHONES } from './speech.mjs';

// before[letters]after=sounds, the first that fits. In the contexts: # one or more vowels, : any consonants, ^ one
// consonant, . a voiced one, + e, i or y, % a common ending, & a hissing sound, @ a sound that u follows without a y, a
// space the word's edge
const RULES = `[A]NIE=AE
[AS]A=AA S
 AM[I]=IY
TA[S]=S
[WAR]DS=W ER
[N]CO =NG
[E]REM=EH R
RR[OR]=ER
[W]HOO=W
[I]GI=IH
D[O]NE=AH
O[CH]=K
[O]GET=AX
[EA]THER=EH
W[O]L=UH
O[O]=
QU[AL]=AA L
[AL]I=AE L
UST[O]=AX
 C[C]=S IY
 [C]C=S IY
[O]X=AA
EV[I]C=AY
[A]VA =AA
[IN]DO=IH N
P[U]N=AH
[E]RO =IH R
[A]KI =AA
AV[I]O=
A[V]IO=V Y
[E]CIAT=IY
CH[AR]D=ER
MF[OR]=ER
L[AR]S=ER
[CI]AT=SH IY
[A]X=AE
[I]TY=IH
[O]DEL=AA
[BE]I=B IY
[NG]RA=N G
RU[IS]=Z
P[U]S=UH
G[AR]ET=ER
P[U]TS=UH
D[E]P=IX
P[O]NT=AA
R[U]ME=AX
 L[I]C=AY
 [IR]R=IX
N[E]C=EH
D[O]NAT=OW
[E]GEN=EH
[EI]R=IH
O[L]K=
[O]LK=OW
[M]C=M AX
[AL]ES=EY L
[AL]E =EY L
[AL]E=AE L
[I]VI=IH
ALL[OW]=AW
[S]IDE =S
[U]LDE=OW
PO[U]R=AO
U[R]AG=
 RO[U]G=AH F
CO[U]RS=AO
BOU[R]=
[U]RCH=ER
[U]RC=AO R
TO[U]C=AH
[U]V=UW
O[U]RT=AO R
U[R]T=
[U]RT=ER
[U]RT=AO
TO[U]R=UH
U[L]D =
[U]LD=UH
[U]SLY=AX
[U]BL=AH
O[U]G=AO
O[U]P=UW
O[U]R=ER
O[U]S =AX
O[U]=AW
[O]U=
VI[O]=AX
[QUAR]E=K W EH R
W[Y]E=
[AW]Y=AO Y
V[OW]=AW
HE[S] =Z
E[E]R=IH R
BE[A]R=EH
[BE]AUT=B Y
EA[U]T=UW
[BE]R=B ER
E[E]P=IY
 LA[U]G=AE F
A[U] =OW
A[U]=AO
[A]U=
[BE]E=B
BE[A]=IY
[BE]A=B
 [BE]=B EH
X[H]=Z
[DE]R=D ER
[I]AGE=
[E]NIN=AX
[I]SA =IY
[ABLE]D=EY B AX L
[CH]EM=K
[OULD]E=OW L D
[OULD]E=OW D L
[O]CES=AA
LA[S] =S
R[EI]=EY
W[A]S=AA
WH[O]=UW
H[E]RE=EH R
W[A]T=AA
[W]HO=HH
[W]R=
W[H]=
 W[OR]=ER
 [W]=W
[EI] =EY
[A]BA =AA
[S]AG=S
 [E]N=EH
DI[S]O=S
[A]KE=EY
E[W]E=
W[L]=L
[I]TO =IY
 S[I]E=
AN[T]E =T IY
F[IER]=AY ER
[L]LION=L Y
[U]TH=UW
 [SUR]E=SH UH R
G[AL]=AE L
[O]LAN=OW
[N]X=NG
[A]VER=AE
 [SUR]=S ER
 [SUR]=SH UH R
ME[N]U=N Y
[R]SEL=
[IR]RO=IH
 M[IR]=IH R
S[E]V=EH
[OW]A=AX W
[E]DER=EH
C[I]DEN=AX
MEM[OR]=ER
P[A]N=AE
F[O]C=OW
[OU]V=UW
P[OR]A=ER
CL[I]M=AY
[RE]SID=R EH
WOR[R]=
[RE]COV=R IX
 O[C]C=
[C]OOR=K OW
[X]IST=G Z
[E]DIA=IY
PR[E]TT=IH
[TI]AT=SH IY
L[I]ES=AY
Z[AR]D=ER
[E]LESS=
 [H]M=HH
B[C] =S IY
[B]C =B IY
C[O]LO=AH
R[E]VI=IY
[H]ONES=
[A]LA =AA
 [AL]LI=AE L
N[SUR]=SH UH R
MB[ARR]=EH R
F[A]TH=AA
HR[EA]=EH
BR[OA]=AO
 G[H]=
S[S]UE=SH
[IS]T=IH S
N[I]A =
[N]IA =N Y
B[OUR]=ER
[E]LINE=
B[EA]R=EH
[DE]E=D
[O]J=AX
H[EI]=AY
[I]CR=AY
 TR[I]A=AY
[O]KA=OW
 R[H]=
N[EU]=UW
W[S]E=Z
RT[AI]=AX
N[U]TE=AX
 L[O]SE=UW
[RE]G=R EH
[O]DA =OW
[NG]E =N JH
[I]CO =IY
Y[O]NE=AX
[AL]LY=AE L
[N]Q=NG
T[OU]C=AH
W[EA]K=IY
M[ARR]=EH R
[E]GAL=IY
[AU] =OW
F[I]NAL=AY
[I]EU=
[O]SA=OW
B[OTHER]=AA DH ER
ST[AR]D=ER
I[R]M=
[I]RM=ER
F[I]R=AY
[W] =
H[L]=L
A[O] =AW
T[Z]=S
ISE[D]=D
R[R]U=
[IS]S=IH
M[IS]=AX S
[AL]P=AE L
B[L]EM=L
[G]N =
[I]LA =IY
PPL[Y]=AY
 V[I]TA=AY
[D]J=
D[OW]N=AW
U[S] =S
BUS[I]=
[S]B=Z
RU[I]T=
[O]NNE=AA
[P]ION=P IY
I[S]L=
[CH]OR=K
[O]BO=OW
[OUR]A=ER
[AL]B=AE L
EV[E]RY=
VER[Y]=IY
[EA]RN=ER
SCR[I]B=AY
M[B]S=
[R]N=
F[O]N=AA
[RE]COR=R AX
B[S]ER=Z
[O]NA =OW
J[OUR]=ER
 E[L]EM=L AX
[E]BO=
T[IR]E=AY ER
[RE]COG=R EH
[E]RIF=EH R
LIS[T]E=
RA[S] =Z
F[A]V=EY
[O]NS=AA
[I]EC=
[L]IAT=L IY
IS[O]N=AX
SU[I]T=
[IEN]D=EH N
S[T]LE=
[O]NEY=AH
[E]NI=IY
 T[A]ST=EY
T[I]TL=AY
[C]Q=
[S]EL=S
[A]O=
[CH]E =SH
[O]GRAM=OW
[IN]N=IH
[O]TA=OW
[O]FE=AX
BR[OW]=AW
CT[OR]Y=ER
[A]E=EY
 [G]IN=JH
A[S]E =S
[O]LT=OW
[E]MAN=
 C[OW]=AW
H[AL]L=AE L
[EA]CT=IY AE
[AL]V=AE L
VA[L]U=L Y
R[EA]LI=IY AX
T[OUR]=UH R
A[U] =OW
L[OOD]=AH D
 L[AU]G=AE F
[AL]F=AE
[D]ULE=JH
R[SION]=ZH AX N
[H]ONO=
[O]TEC=AX
[S]IS =S
P[AR]AT=ER
[SM] =Z M AX
[WAR]D =W ER
H[EA]V=EH
[O]LA =OW
FOR[T]U=CH
[I]EF=
I[E]F=IY
[I]KE=AY
[OR]REC=ER
R[R]EC=
[E]WE=UW
[E]RIA=IH R
[EV]ERY=EH V R
EF[L]=L
[WAR]E=W EH R
[I]OL=AY
[N]IO=N Y
M[N]=
[A]CE=EY
[I]EVE=
D[O]N=AA
SY[CH]=K
 [P]S=
[S]A =S
[I]NO =IY
[I]EL=
I[E]L=IY
[O]MA=OW
[EA]RC=ER
P[O]ST=OW
F[I]NE=AY
[R]C=
[AL]C=AE L
DE[A]=
[X]CE=K
[I]LE=AY
[A]DA =AA
[U] =UW
PR[OV]E=UW V
[W]ER=
[RE]F=R EH
[RE]F=R AX
H[EA]R=AA
[I]TA =IY
[AR]I =AA R
CR[EA]T=IY EY
[OR]AT=ER
[NG]ING=NG
[E]X=EH
OU[S]E=S
V[I]V=AY
QU[A]=AA
W[EA]=EH
[E]NED=AX
[QU]E =K
M[B] =
T[OW]=AW
[Y]C=AY
[C]CU=
B[U]LL=UH
[E]RIC=EH R
I[S] =S
[L]IA=L Y
L[I]A=
F[OO]T=UH
[O]TI=OW
[I]X=IH
[E]NER=EH
I[O]N=AX
 [EA]R=ER
G[E]O=
OMP[L]=L
IF[Y]=AY
 EA[R]=
T[I]ME=AY
 H[O]N=AA
[I]NA =IY
DI[S]A=S
O[S] =Z
[EA]U=
[A]MA =AA
[O]TO=OW
R[I]V=AY
[E]RIO=IH R
[I]U=IY
 [I]DE=AY
BR[EA]K=EY
 E[X]A=G Z
[I]ON=
[A]H=AA
[OR]R=AO
W[A]N=AA
[Z]Z=
 D[I]A=AY
[L]ESS=L
[O]S =OW
[ON] =AA N
[A]TO=EY
UR[R]=
[O]PER=AA
 [ARR]=ER
[AI] =AY
[N]CT=NG
[C]CO=
[OA]R=AO
R[L]=L
[OF]F=AO
[E]RR=EH
L[I]NE=AY
R[O]L=OW
[EE]R=IH R
[TO] =T OW
[U]LA=Y AX
[E]LY =
[E]L=EH
[E]MEN=
[EA]R=IH
[D]GE=
 [DE]=D EH
[B]B=
[D]D=
[A] =AA
[I]O=IY
[F]F=
E[R]=
[E]R=ER
[T]CH=
[I]A=IY
[M]M=
[I] =IY
[N]N=
[P]P=
[T]T=
[A] =AX
 [ARE] =AA R
 [AR]O=AX R
[AR]#=EH R
 ^[AS]#=EY S
[A]WA=AX
[AW]=AO
 :[ANY]=EH N IY
[A]^+#=EY
#:[ALLY]=AX L IY
 [AL]#=AX L
[AGAIN]=AX G EH N
#:[AG]E=IH JH
[A]^+:#=AE
 :[A]^+ =EY
[A]^%=EY
 [ARR]=AX R
[ARR]=AE R
 :[AR] =AA R
[AR] =ER
[AR]=AA R
[AIR]=EH R
[AI]=EY
[AY]=EY
[AU]=AO
#:[AL] =AX L
#:[ALS] =AX L Z
[ALK]=AO K
[AL]^=AO L
 :[ABLE]=EY B AX L
[ABLE]=AX B AX L
[ANG]+=EY N JH
[A]=AE
 [BE]^#=B IH
[BEING]=B IY IH NG
 [BOTH] =B OW TH
 [BUS]#=B IH Z
[BUIL]=B IH L
[B]=B
 [CH]^=K
^E[CH]=K
[CH]=CH
 S[CI]#=S AY
[CI]A=SH
[CI]O=SH
[CI]EN=SH
[C]+=S
[CK]=K
[COM]%=K AH M
[C]=K
#:[DED] =D IH D
.E[D] =D
#^:E[D] =T
 [DE]^#=D IH
 [DO] =D UW
 [DOES]=D AH Z
 [DOING]=D UW IH NG
 [DOW]=D AW
[DU]A=JH UW
[D]=D
#:[E] =
' ^:[E] =
 :[E] =IY
#[ED] =D
#:[E]D =
[EV]ER=EH V
[E]^%=IY
[ERI]#=IY R IY
[ERI]=EH R IH
#:[ER]#=ER
[ER]#=EH R
[ER]=ER
 [EVEN]=IY V EH N
#:[E]W=
@[EW]=UW
[EW]=Y UW
[E]O=IY
#:&[ES] =IH Z
#:[E]S =
#:[ELY] =L IY
#:[EMENT]=M EH N T
[EFUL]=F UH L
[EE]=IY
[EARN]=ER N
 [EAR]^=ER
[EAD]=EH D
#:[EA] =IY AX
[EA]SU=EH
[EA]=IY
[EIGH]=EY
[EI]=IY
 [EYE]=AY
[EY]=IY
[EU]=Y UW
[E]=EH
[FUL]=F UH L
[F]=F
[GIV]=G IH V
 [G]I^=G
[GE]T=G EH
SU[GGES]=G JH EH S
[GG]=G
 B#[G]=G
[G]+=JH
[GREAT]=G R EY T
#[GH]=
[G]=G
 [HAV]=HH AE V
 [HERE]=HH IY R
 [HOUR]=AW ER
[HOW]=HH AW
[H]#=HH
[H]=
 [IN]=IH N
 [I] =AY
[IN]D=AY N
[IER]=IY ER
#:R[IED] =IY D
[IED] =AY D
[IEN]=IY EH N
[IE]T=AY EH
 :[I]%=AY
[I]%=IY
[IE]=IY
[I]^+:#=IH
[IR]#=AY R
[IZ]%=AY Z
[IS]%=AY Z
[I]D%=AY
+^[I]^+=IH
[I]T%=AY
#^:[I]^+=IH
[I]^+=AY
[IR]=ER
[IGH]=AY
[ILD]=AY L D
[IGN] =AY N
[IGN]^=AY N
[IGN]%=AY N
[IQUE]=IY K
[I]=IH
[J]=JH
 [K]N=
[K]=K
[LO]C#=L OW
L[L]=
#^:[L]%=AX L
[LEAD]=L IY D
[L]=L
[MOV]=M UW V
[M]=M
E[NG]+=N JH
[NG]R=NG G
[NG]#=NG G
[NGL]%=NG G AX L
[NG]=NG
[NK]=NG K
 [NOW] =N AW
[N]=N
[OF] =AX V
[OROUGH]=ER OW
#:[OR] =ER
#:[ORS] =ER Z
[OR]=AO R
 [ONE]=W AH N
[OW]=OW
 [OVER]=OW V ER
[OV]=AH V
[O]^%=OW
[O]^EN=OW
[O]^I#=OW
[OL]D=OW L
[OUGHT]=AO T
[OUGH]=AH F
 [OU]=AW
H[OU]S#=AW
[OUS]=AX S
[OUR]=AO R
[OULD]=UH D
^[OU]^L=AH
[OUP]=UW P
[OU]=AW
[OY]=OY
[OING]=OW IH NG
[OI]=OY
[OOR]=AO R
[OOK]=UH K
[OOD]=UH D
[OO]=UW
[O]E=OW
[O] =OW
[OA]=OW
 [ONLY]=OW N L IY
 [ONCE]=W AH N S
[ON ' T]=OW N T
C[O]N=AA
[O]NG=AO
 ^:[O]N=AH
I[ON]=AX N
#:[ON] =AX N
#^[ON]=AX N
[O]ST =OW
[OF]^=AO F
[OTHER]=AH DH ER
[OSS] =AO S
#^:[OM]=AH M
[O]=AA
[PH]=F
[PEOP]=P IY P
[POW]=P AW
[PUT] =P UH T
[P]=P
[QUAR]=K W AO R
[QU]=K W
[Q]=K
 [RE]^#=R IY
[R]=R
[SH]=SH
#[SION]=ZH AX N
[SOME]=S AH M
#[SUR]#=ZH ER
[SUR]#=SH ER
#[SU]#=ZH UW
#[SSU]#=SH UW
#[SED] =Z D
#[S]#=Z
[SAID]=S EH D
^[SION]=SH AX N
[S]S=
.[S] =Z
#:.E[S] =Z
#^:##[S] =Z
#^:#[S] =S
U[S] =S
 :#[S] =Z
 [SCH]=S K
[S]C+=
#[SM]=Z M
#[SN] '=Z AX N
[S]=S
 [THE] =DH AX
[TO] =T UW
[THAT] =DH AE T
 [THIS] =DH IH S
 [THEY]=DH EY
 [THERE]=DH EH R
[THER]=DH ER
[THEIR]=DH EH R
 [THAN] =DH AE N
 [THEM] =DH EH M
[THESE] =DH IY Z
 [THEN]=DH EH N
[THROUGH]=TH R UW
[THOSE]=DH OW Z
[THOUGH] =DH OW
 [THUS]=DH AH S
[TH]=TH
#:[TED] =T IH D
S[TI]#N=CH
[TI]O=SH
[TI]A=SH
[TIEN]=SH AX N
[TUR]#=CH ER
[TU]A=CH UW
 [TWO]=T UW
[T]=T
 [UN]I=Y UW N
 [UN]=AH N
 [UPON]=AX P AO N
@[UR]#=UH R
[UR]#=Y UH R
[UR]=ER
[U]^ =AH
[U]^^=AH
[UY]=AY
 G[U]#=
G[U]%=
G[U]#=W
#N[U]=Y UW
@[U]=UW
[U]=Y UW
[VIEW]=V Y UW
[V]=V
 [WERE]=W ER
[WA]S=W AA
[WA]T=W AA
[WHERE]=W EH R
[WHAT]=W AA T
[WHOL]=HH OW L
[WHO]=HH UW
[WH]=W
[WAR]=W AO R
[WOR]^=W ER
[WR]=R
[W]=W
[X]=K S
[YOUNG]=Y AH NG
 [YOU]=Y UW
 [YES]=Y EH S
 [Y]=Y
#^:[Y] =IY
#^:[Y]I=IY
 :[Y] =AY
 :[Y]#=AY
 :[Y]^+:#=IH
 :[Y]^#=AY
[Y]=IH
[Z]=Z`;
const CLASS = { '#': '[AEIOUY]+', '.': '[BDVGJLMNRWZ]', '%': '(?:ER|E|ES|ED|ING|ELY)', '&': '(?:S|C|G|Z|X|J|CH|SH)', '@': '(?:T|S|R|D|L|Z|N|J|TH|CH|SH)', '^': '[BCDFGHJKLMNPQRSTVWXZ]', '+': '[EIY]', ':': '[BCDFGHJKLMNPQRSTVWXZ]*' };
// which vowel is stressed, the first that fits: how the word begins (re-) or ends (-tion), how many vowels it has (if it
// matters; 5: or more), and the vowel, a the first, counted from the word's beginning or from its end
const STRESS = `rei-a amaz-b -sesd bes-b -isedc purs-b -an2b -eyb inte-2b cop-a -cientb -ctorb ah-b -ulac eq-b -anteb -kerd esta-b -itedc came-a -oesb ov-a -zb -rnala arro-a hel-a -rabled prod-b -o2b info-b -ing2b -eera -nyd aff-2b emb-b -icb regi-3a -iallyc -nnea -osb -ciousa alr-b belo-b -ning4c betr-b allo-b agre-b repr-c -neda crea-b -atorsd -ntala -diac empl-b -adea -dyd -red -sec -asb -aua -cianb -ahb succ-b -tyc -des2a begi-b unl-b -ged2a conf-2b with-b -ilyc -eringc perf-b -cesd -llea dea-a -ciala -eena forg-b abo-b -siveb -ctingb -iesc -lfa tran-b -tiala -enda -encec -er2b -sed2a surv-b -oon2a -ctiveb arr-b beh-b anno-b -smd en-3b acco-b -meda disa-c -icac -riac -quea cou-a -verb -iona inv-b -onsb rea-a -ab -ettea -veda -ioc imp-b -dedb -icsb -dingb -cta -tec supp-b -atord comp-2b ad-b ass-b un-2b co-3b att-b -ib ap-b -aryd -lyd -iona -gd dis-b ex-b -ob -atedd -tedb de-b -icb -onsb -ab re-b -iona`;
// words and their sounds, a letter for each: ' is before the stressed vowel (if none is marked, the first), a comma before
// one that is half stressed, and - before a word with no stress
const SAID = `a -x aah a aargh arg aba ,Eb,Y'E abandon xb'Andxn abandoned xb'Andxnd abra abrx absolutely ,Absxl'UtlY abstract Abstr'Akt abyss xb'is abyssal xb'isxl ac 'Es'Y acc ,Is,Ys'Y accelerate Aks'elR,Et acceleration ,Aks,elR'ESxn accent xks'ent accents Aksents accept Aks'ept acceptance Aks'eptxns access 'Aks,es accessible Aks'esxbxl ach 'Es'Y'EC achievement xC'Yvmxnt achoo aC'U acquired xkw'IRd across xkr'os activity Akt'ivxtY actual AkCxwxl actually 'AkC,UxlY ada Edx adam Adxm adios ,adY'Os admiral AdmRxl advantage Adv'AntXJ advice Adv'Is aerodynamic ,erOdIn'AmXk afraid xfr'Ed afternoon ,AftRn'Un aga agx agency EJxnsY ago xg'O agua agwx ah a aha ah'a ahem xh'em ahh a aho ahO ahoy xh'j aircraft 'erkr,Aft airport 'erp,ort aja Ix aka akx akin xk'in ala Alx alan Alxn alas xl'As alchemist AlCxmXst alcohol 'Alkxh,al alert xl'Rt ali alY alien ElYxn aliens ElYxnz align xl'In alive xl'Iv allan Alxn alley AlY allin xl'in ally AlI aloha xl'Oha alongside xl'oNs'Id already olr'edY alright ,olr'It als Alz although ,olD'O alto AltO aly ElY ama ,E,em'E aman amxn ambush 'Amb,qS ambushes AmbqSXz amen Em'en amin am'Yn ammunition ,Amyxn'iSxn among xm'uN amount xm'Wnt amulet Amyxlxt anal Enxl analytic ,Anxl'itXk anchor ANkR ancient EnCxnt and -xnd ander AndR andre 'andr,E andrew AndrU angela AnJxlx angeles AnJxlXs anger ANgR animation ,Anxm'ESxn animations ,Anxm'ESxnz anniversary ,Anxv'RsRY another xn'uDR antes AntYz antimatter AtIm'AtR anymore ,enYm'or anyone 'enYw,un anything 'enYT,iN anywhere 'enYw,er ap ,Ep'Y api ,Ep,Y'I apothecary xp'aTxk,erY apparition ,ApR'iSxn application ,Aplxk'ESxn appropriate xpr'OprYxt april Eprxl ara Arx arcade ark'Ed archive 'ark,Iv archmage 'arCm,EJ area erYx areas erYxz aren arxn aren't arxnt arena R'Ynx argh arg argue argyU argument argyxmxnt arguments argyxmxnts armory armRY around R'Wnd arr ar arrow ArO arrows ArOz articulated art'ikyxl,EtXd artifact 'artxf,Akt artillery art'ilRY aside xs'Id asleep xsl'Yp asset 'As,et assets 'As,ets asshole AshOl assure xS'qr ata atx atmosphere 'Atmxsf,ir attitude 'Atxt,Ud attorney xt'RnY aus Wz authored oTRd authoritative xT'orxt,EtXv authorized 'oTR,Izd automatic ,otxm'AtXk automatically ,otxm'AtXklY autopilot 'otOp,Ilxt aux O av ,Ev'Y ava Evx avant xv'ant avenue 'Avxn,U avoid xv'jd aw o award xw'ord awesome asxm aww o axes 'Aks,iz ay I aye I babu bab'U backdrop b'Akdr,ap backend b,Ak'end bah ba balik balXk ballet bAl'E bam bAm barbara barbRx barbarian barb'erYxn barbarians barb'erYxnz baroness berxnXs barra barx barras bArxz barricade b'Arxk,Ed baseball b'Esb'ol basically bEsXklY basilisk b'AsXl,isk basketball b'Askxtb,ol bass bEs batman b'Atm,An battalion bxt'Alyxn bc b,Ys'Y be bY beard bird became bXk'Em because bXk'oz become bXk'um becomes bXk'umz becoming bXk'umXN bee bY beef bYf been bin before bXf'or began bXg'An begun bXg'un behavior bXh'EvyR behemoth bxh'YmxT believe bXl'Yv believes bXl'Yvz beneath bXn'YT bere bir berlin bRl'in berserker bRs'RkR besides bXs'Idz beware bXw'er beyond bX'and bi bI bible bIbxl bien bYn bio b,I'O blackjack bl'AkJ,Ak blah bla blockade bl,ak'Ed bodies badYz bond band bonjour bxnZ'qr bonus bOnxs boo bU boolean bUl'Yxn bosun bOsxn bought bat boundary bWndRY bouquet bUk'E bow bO bows bOz boyfriend b'jfr,end brainstorm br'Enst,orm bravery brEvRY bravo bravO breakfast brekfxst breastplate br'estpl,Et breath breT breathe brYD breathing brYDXN brian brIxn britain britxn british britXS broadcast br'odk,Ast bronze branz brr bR budget buJXt bue bwe builtin b'ilt,in bullshit b'qlS,it bureau byqrO buri bqrY buried berYd bury berY bush bqS c'mon kxm'an caches kASXz california k,Alxf'ornyx campaign kAmp'En campana kamp'Anx canal kxn'Al cannonball k'Anxnb,ol cannot kAnat canyon kAnyxn capable kEpxbxl capsule kApsxl captain kAptxn captain's kAptxnz career kR'ir carlos karlOs carol kArxl catacomb k'Atxk,Om catacombs k'Atxk,Omz catalogue k'Atxl,og catherine kATRxn cauldron kaldrxn cause kuz caused kazd causes kazxz causing kazXN cb s,Yb'Y cc s,Ys'Y cd s,Yd'Y ce s,Y'Y cele sYl celestial sxl'esCxl cello CelO centaur s'ent,or centimeter s'entxm,YtR centimeters s'entxm,YtRz centre sentR centurion sent'qrYxn ceremony s'erxm,OnY chamber CEmbR champagne SAmp'En champion CAmpYxn champions CAmpYxnz championship C'AmpYxnS,ip championships C'AmpYxnS,ips chaos kEas chaotic kE'atXk character kerXktR characters kArxktRz charisma kR'izmx charlotte Sarlxt chasing CEsXN chassis CAsY che CE checkpoint C'ekp,jnt cheer Cir chef Sef chequered CekRd ches Ces chess Ces chi kI chicago Sxk'ag,O chicane SXk'En childhood C'Ildh,qd children Cildrxn chimera CXm'erx china CInx chinese CIn'Yz chloe klOY chocolate Coklxt choir kwIR christ krIst christmas krismxs chuckling CuklXN cia s'Y'I'E ciao CW cie sY cigarette s,igR'et cigarettes s,igR'ets cima CYmx cinder sindR cinema sinxmx circuit sRkxt circumstances s'Rkxmst,Ansxz citizen sitxzxn citizens sitxzxnz clarinet kl,erxn'et client klIxnt clients klIxnts climbing klImXN clinic klinXk close klOs closed klOzd closes klOzXz closest klOsxst closet klazxt closing klOzXN clothes klODz clown klWn codex k'Od,eks coherent kOh'irxnt coincidence kO'insXdxns collects kxl'ekts college kalXJ colonel kRnxl colored kulRd colosseum k,alxs'Yxm combat kambAt combine kambIn combo k'amb,O combos k'amb,Oz comedy kamxdY comet kamxt comfort kumfRt comfortable kumfRtxbxl command kxm'And commit kxm'it como kOmO companies k'umpxn,Yz company k'umpxn,Y compass kumpxs compatibility kxmp,Atxb'ilxt,Y competition k,ampxt'iSxn completion kxmpl'YSxn composition k,ampxz'iSxn computation k,ampyxt'ESxn comrade k'amr,Ad concern kxns'Rn confident kanfxdxnt configuration kxnf,igyR'ESxn congratulations kxngr,ACxl'ESxnz conjure kanJR conquer kaNkR consequences k'ansxkw,ensxz consider kxns'idR consistently kxns'istxntlY constellation k,anstxl'ESxn constitution k,anstxt'USxn consume kxns'Um contact k'ant,Akt contacts k'ant,Akts contain kxnt'En contains kxnt'Enz contracts k'antr,Akts contradictory k,antrxd'iktRY contrast kantrAst control kxntr'Ol controls kxntr'Olz conversation k,anvRs'ESxn conversations k,anvRs'ESxnz convex kxnv'eks convince kxnv'ins convinced kxnv'inst cooldown k'Uld,Wn cooperative kO'apR,EtXv copied kapYd copies kapYz corporal korpRxl corps kor corpses korpsxz corridor korxdR cos kos cost kast coughing kafXN could've kqdxv couldn't kqdxnt countries kuntrYz country kuntrY coup kU coupes kUps couple kupxl cousin kuzxn coverage kuvRxJ coward kWRd creature krYCR creatures krYCRz crescendo krXS'endO crimson krimzxn croissant kw,as'ant crossbow kr'osb,O crowd krWd crown krWn crusader krUs'EdR cutscene k'uts,Yn cyan sI'An cybernetic s,IbRn'etXk cyborg s'Ib,org cyclops s'Ikl,ops damaged dAmxJd dana dEnx daniel dAnyxl das dAs dass dAs david dEvXd davis dEvxs daya dIx dc d,Ys'Y de dY deactivated d,Y'AktXv,EtXd deal dYl dealer dYlR dealing dYlXN dean dYn dear dir deathmatch d'eTm,AC debris dxbr'Y debt det debuff dYb'uf debug dYb'ug decent dYsxnt decide d,is'Id decided d,is'IdXd deeply dYplY definition d,efxn'iSxn deja dYJx demon dYmxn demons dYmxnz demonstration d,emxnstr'ESxn dennis denXs deny dXn'I depot dYpO derek derXk des des desert dezRt deserted dXz'RtXd desire dXz'IR desperate desprXt destination d,estxn'ESxn destiny destxnY determined dXt'Rmxnd detonation d,etxn'ESxn deux dU developed dXv'elxpt devil devxl dexterity dekst'erxtY dia dYx dialog dIxlog dialogue d'Ixl,og diamond dImxnd diamonds dImxndz dias dIxz diesel dYsxl differently difrxntlY difficulty difxkxltY directly dR'ektlY disable dXs'Ebxl disappear d,isxp'ir disappeared d,isxp'ird disappointed d,isxp'jntXd disaster dXz'AstR disconnected d,iskxn'ektXd disease dXz'Yz dishes diSxz distance distxns distances distxnsxz distant distxnt distribution d,istrxby'USxn district distrXkt divine dXv'In divorce dXv'ors divorced dXv'orst djinn Jin dna d'Y,en'E documentation d,akyxment'ESxn documented d'akyxm,entxd does duz doesn't duzxnt dojo dOJO domain dOm'En domination d,amxn'ESxn don't dOnt dos dos doss dos doth duT doubloon dxbl'Un doubloons dxbl'Unz doubt dWt doug dug downloaded d'Wnl,OdXd downstairs d'Wnst'erz downtown d'Wnt'Wn dozen duzxn dr drIv drawer dror dreadnought dr'edn,ot driven drivxn driving drIvXN drove drOv drowned drWnd dual dUxl dungeon dunJxn dunno dxn'O durante dqr'antY duration d'qr'ESxn dylan dilxn ear Yr early RlY ears irz ease Yz echo ekO edi YdY education ,eJxk'ESxn eek Yk effects Xf'ekts effort efRt eh e ein In electricity Xl,ektr'isxtY elena elxna eleven Xl'evxn eleventh Xl'evxnT eli YlI elimination Xl,imxn'ESxn elixir Xl'iksR elizabeth Xl'izxbxT em -xm ember embR emerald emrxld emergency Xm'RJxnsY emit Xm'it emo 'Ym,O empire empIR emporium ,emp'orYxm enable en'Ebxl encore 'ank,or endgame 'endg,Em enemy enxmY energy enRJY engaged eng'EJd engagement eng'EJmxnt engineer 'enJxn'ir england iNglxnd english iNglXS enjoy ,enJ'j enjoyed ,enJ'jd enough Xn'uf entirely Xnt'IRlY entre antrE envelope 'envxl,Op episode 'epxs,Od equal Ykwxl equals Ykwxlz equate Xkw'Et equation Xkw'EZxn er R era erx erase Xr'Es ere er es es escape Xsk'Ep escaped Xsk'Ept escort esk'ort escudo esk'UdO esta estx este estE ester estR etc ,ets'etRx europe yqrxp eva Evx evacuate Xv'Akyx,Et evening YvnXN event Xv'ent events Xv'ents eventually Xv'enCxwxlY everybody 'evrYb,adY everyday 'evrYd'E everyone 'evrYw,un everything 'evrYT,iN everywhere 'evrYw,er evil Yvxl ew YU eww YU excellent eksxlxnt excited Xks'Itxd excuse Xksky'Uz excuses Xksky'UsXz execution ,eksxky'USxn exhausted Xgz'ostXd existence egz'istxns exit egzXt expedition ,ekspxd'iSxn experience Xksp'irYxns experiment Xksp'erxmxnt expert ekspRt explanation ,eksplxn'ESxn explicitly Xkspl'isxtlY exploration ,eksplR'ESxn explosive Xkspl'OsXv exponent 'eksp,Onxnt export eksport exported Xksp'ortxd exporter Xksp'ortR exporting Xksp'ortXN exposure Xksp'OZR extraordinary ,ekstrx'ordxn,erY extraterrestrial ,ekstrxtR'estrYxl faceted fAsxtXd failure fElyR failures fElyRz familiar fxm'ilyR families fAmxlYz famous fEmxs fantastic fAnt'AstXk farewell f,erw'el fata fatx favorite fEvRXt favourite fEvRXt fbi 'efb'Y'I fe fE february f'ebyxw,erY feedback f'Ydb,Ak female f'Ym,El fever fYvR fiance fY'ans,E fica fIkx fifteenth fXft'YnT figure figyR figured figyRd figures figyRz filename f'Iln,Em finale fxn'AlY fini fYnY finish finXS finite f'In,It fir fR fired fIRd fires fIRz firing fIrXN first fRst flintlock fl'intl,ak flower flWR flowers flWRz focused fOkxst food fUd footprint f'qtpr,int footsteps f'qtst,eps for -for foreign forxn forever fR'evR forget fRg'et forgive fRg'iv forgot fRg'at forgotten fRg'atxn format f'orm,At formation form'ESxn formats f'orm,Ats four for fourteen f'ort'Yn fourteenth f'ort'YnT francisco frAns'iskO frei frI freier frER friday frIdY from frum frontier frxnt'ir frost frost fullscreen f'qlskr,Yn gah ga gamepad g'Emp,Ad gameplay g'Empl,E gara gArx garage gR'aZ garis gArXs gas gAs gasoline g'Asxl,Yn gauche gOS gauge gEJ gauntlet gontlxt gear gir gears girz generation J,enR'ESxn genius JYnyxs genre Zanrx geometries JY'amxtrYz geometry JY'amxtrY geri J'er,Y ghosts gOsts giant JIxnt giants JIxnts gimme gimY girlfriend g'Rlfr,end glacier glESR gladiator gl'AdY,EtR gladiators gl'AdY,EtRz global glObxl goddamn g'add,Am godlike g'adl,Ik golem gOlxm golems gOlxmz gone gon gonna ganx goodbye g,qdb'I gotta gatx governed guvRnd gracias grasYxz grandfather gr'Andf,aDR grandma grAndma grandmaster gr'Andm,AstR grandpa gr'Andp,a grateful grEtfxl grey grE grimoire grXmw'ar gross grOs grr gR gryphon grifxn guarantee g,erxnt'Y guitar gXt'ar gunship g'unS,ip ha ha hadn't hAdxnt hah ha haha h'ah,a hahaha h'ah,ah,a hairpin h'erp,in halberd hAlbRd hall hol hallelujah h,Alxl'Uyx handsome hAnsxm hangar hANR hanging hANXN happiness hApYnxs hardware h'ardw,er harpsichord h'arpsxk,ord harry herY haske hEsk hasn't hAzxnt hath hAT haven hEvxn haven't hAvxnt he'd hYd he'll hYl he's hYz headed hedxd headquarters h'edkw,ortRz headshot h'edS,at health helT healthy helTY hear hYr heard hRd hearing hYrXN heh he hehe h'eh,e helicopter h'elXk,aptR hello hxl'O hemisphere h'emXsf,ir here hYr here's hirz heroes hirOz heroic hXr'OXk heroine herOxn hey hE hi hI hier hIR hieroglyphics h,IrOgl'ifXks highscore h'Isk,or hindi hindY hired hIRd his hiz hiss his history histRY hitbox h'itb,aks hither hiDR hitler hitlR hm hm hmm hm hmph hmf hoho h'Oh,O hohoho h'Oh,Oh,O hollywood h'alYw,qd hologram h'alxgr,Am holographic h,alxgr'AfXk holy hOlY horizon hR'Izxn horizontal h,orxz'antxl hospital h'asp,itxl hostile hastxl hotel hOt'el hourglass 'WRgl,As house hWs housing hWzXN howard hWRd hp 'ECp'Y hr 'EC'ar html ,ECt,Y,em'el huh hu hundred hundrxd hydra hIdrx hyperspace h'IpRsp,Es hz hRtz i'd Id i'll Il i'm Im icon Ikan ideas Id'Yxz identification Id,entxfxk'ESxn idle Idxl ignition ,ign'iSxn ignore ,ign'or ignored ,ign'ord illegal ,il'Ygxl illusion ,il'UZxn illusionist ,il'UZxnxst imagination ,im,AJxn'ESxn imagine ,im'AJxn immediate ,im'Yd,Yxt immediately ,im'Yd,YxtlY immortal ,im'ortxl immunity ,imy'UnxtY impact ,imp'Akt implementation ,implxment'ESxn implemented 'implxm,entxd import ,imp'ort important ,imp'ortxnt imported ,imp'ortXd impossible ,imp'asxbxl impressed ,impr'est impression ,impr'eSxn impressive ,impr'esXv improve ,impr'Uv incantation ,ink'Ant'ESxn include ,inkl'Ud included ,inkl'Udxd includes ,inkl'Udz including ,inkl'UdXN incomplete ,inkxmpl'Yt incorrect ,inkR'ekt incredible ,inkr'edxbxl incredibly ,inkr'edxblY indeed ,ind'Yd independent ,indXp'endxnt indigo 'indxg,O indirect ,indR'ekt indistinct ,indXst'iNkt individual ,indxv'iJxwxl industrial ,ind'ustrYxl infernal ,inf'Rnxl inform ,inf'orm information ,infRm'ESxn informed ,inf'ormd infrastructure ,infrxstr'ukCR initial ,in'iSxl initialized ,in'iSxl,Izd initiated ,in'iSY,Etxd injured inJRd ink iNk inline ,inl'In innkeeper 'ink,YpR innocent inxsxnt input 'inp,qt inputs 'inp,qts inquisitor ,inkw'izxtR insane ,ins'En insist ,ins'ist inspect ,insp'ekt inspection ,insp'ekSxn inspector ,insp'ektR inspiration ,inspR'ESxn inspired ,insp'IRd install ,inst'ol installed ,inst'old instantiate ,inst'AnSY,Et instead ,inst'ed instruction ,instr'ukSxn instructions ,instr'ukSxnz insurance ,inS'qrxns intact ,int'Akt integer intxJR integration ,intxgr'ESxn intelligence ,int'elxJxns intelligent ,int'elxJxnt intend ,int'end intense ,int'ens intent ,int'ent interact ,intR'Akt interaction ,intR'AkSxn intercept ,intRs'ept interested intrxstXd intergalactic ,intRgxl'AktXk interleave ,intRl'Yv interleaved ,intRl'Yvd internal ,int'Rnxl international ,intRn'ASxnxl internet 'intRn,et interpolation ,it'Rpxl,ESxn interrupt ,intR'upt intersection ,intRs'ekSxn interstellar ,intRst'elR into intU introduce ,intrxd'Us intruder ,intr'UdR intruders ,intr'UdRz invalid Xnv'AlXd invented ,inv'entxd inventory ,invxnt'orY inverse ,inv'Rs inversion ,inv'RZxn invert ,inv'Rt inverted ,inv'RtXd investigate ,inv'estxg,Et investigation ,inv,estxg'ESxn invisibility ,inv,izxb'ilxtY invisible ,inv'izxbxl invitation ,invXt'ESxn invite ,inv'It invited ,inv'Itxd invocation ,invxk'ESxn invoked ,inv'Okt involved ,inv'alvd iron IRn is iz island Ilxnd islands Ilxndz isn't izxnt isolated 'Isxl,Etxd it'd itxd it's its ita Itx italian ,it'Alyxn italy itxlY itself ,its'elf ja ya jacob JEkxb january J'AnyU,erY japan Jxp'An japanese J,Apxn'Yz jealous Jelxs jere JerY jersey JRzY jesse JesY jesus JYzxs jiri JirY jonathan JanxTxn judgment JuJmxnt juggernaut J'ugRn,ot juice JUs july J,Ul'I junior JUnyR kaboom kxb'Um kali k'al,Y kanan kEnxn karibu k,er'YbU kasi kazY katana kxt'anx kaya kayx ke ke kidnapped k'idn,Apt kies kIs kila kilx killstreak k'ilstr,Yk kilogram k'ilxgr,Am kilograms k'ilxgr,Amz kilometer kxl'amxtR kilometers kxl'amxtRz kinda kIndx kir kir kira kira kiri kirY kirin kirXn knowledge nalxJ kraken krakxn kula kUlx kusa kUzx labyrinth l'AbR,inT lango laNgO larry lerY las las laser lEzR lasers lEzRz lass lAs lately lEtlY latitudinal l,Atxt'Udxnxl le -lx lead lYd leaderboard l'YdRb,ord leads lYdz legend leJxnd legendary l'eJxnd,erY legion lYJxn legionnaire l'YJxn,er lemme lemY les les less les level levxl levels levxlz leviathan lxv'IxTxn levitation l,evXt'ESxn liar lIR library l'Ibrer,Y lich liC lieutenant lUt'enxnt lifecycle l'Ifs,Ikxl liftoff l'ift,of lily lilY limit limxt limits limxts linda lindx linear linYR lion lIxn live lIv lives lIvz living livXN ln lEn loadout l'Od,Wt locale lOk'Al logarithmic l,agR'iDmXk logo lOgO longbow l'oNb,O longitudinal l,anJxt'Udxnxl loose lUs los lOs loser lUzR loses lUzxz losing lUzXN loss los lost lost lotta latx lou lU louis lUXs lp 'elp'Y ls 'el'es m'lady mxl'EdY m'lord mxl'ord ma'am mAm machine mxS'Yn machinery mxS'YnRY machines mxS'Ynz madame mAdxm magazine m'Agxz,Yn mage mEJ mages mEJXz magnificent mAgn'ifxsxnt maintain mEnt'En major mEJR makeup m'Ek,up malo malO mana manx managed mAnxJd manifest m'Anxf,est mano manO manticore m'AntXk,or mara marx marathon m'erxT,an maria mR'Yx marie mR'Y marimba mR'imbx mario marYO mas maz masa masa maso mAzO mass mAs mata matx matey mEtY matrices mEtrXsXz matrix mEtrXks matthew mATyU mausoleum m,osxl'Yxm maya mIx maybe mEbY mba 'emb'Y'E md ,emd'Y meant ment mech mek mechs meks medium mYdYxm meh me melee m'El,E menus menyUz merci mRs'Y mercier m'Rs,YR mercies m'Rs,Yz mere mir merely mirlY mesa mEsx meta mYtx metaphors metxforz meter mYtR meters mYtRz metre mYtR metres mYtRz mexico m'eksxk,O michael mIkxl michelle mXS'el midfielder m,idf'YldR might've mItxv milady mxl'EdY military m'ilxt,erY millimeter m'ilxm,YtR millimeters m'ilxm,YtRz millisecond m'ilXs,ekxnd milliseconds m'ilXs,ekxndz milord mxl'ord mini minY minigame m'inYg,Em minimap m'inYm,Ap minor mInR minotaur m'inxt,or minotaurs m'inxt,orz minus mInxs minute minxt minutes minxts mire mIr miserable mizRxbxl missile misxl missiles misxlz missus misXz mistake mXst'Ek mistaken mXst'Ekxn mistakes mXst'Eks mm m mmm m mobile mObxl modal mOdxl modern madRn monitor manxtR monolith m'anxl,iT monsieur mxsy'R monte mantY mood mUd mostly mOstlY mountain mWntxn mountains mWntxnz mr mistR mrs misXz ms miz muahaha mw'ah,ah,a mula myUlx multiplayer m'ultYpl,ER multiplier m'ultxpl,IR multiply m'ultxpl,I muri mqrY museum myUz'Yxm must've mustXv mustn't musxnt mwahaha mw'ah,ah,a nada nada nah na naked nEkxd narrator nerEtR nasa nAsx natal nEtxl nathan nETxn national nASxnxl native nEtXv nature nECR navigation n'Avxg'ESxn nearby n'irb'I necessary n'esxs,erY necromancer n'ekrxm,AnsR necromancy n'ekrxm,AnsY needn't nYdxnt neighborhood n'EbRh,qd neon nYan nephew nefyU nerf nRf neu nj newspaper n'Uzp,EpR ng eN ngo eNg'O nicely nIslY nightmare n'Itm,er nineteen n'Int'Yn ninety nIntY ninth nInT nitro nItrO noble nObxl none nun noob nUb northeast n,orT'Yst northwest n,orTw'est nothing nuTXN nova nOvx november nOv'embR novo nOvO nowhere n'Ow,er nth enT nuclear nUklYR nuevo nwEvO o'clock xkl'ak oba Obx obelisk 'abxl,isk obey Ob'E observatory xbz'Rvxt,orY observe xbz'Rv occupied 'akyxp,Id ocean OSxn october akt'ObR of -xv offense xf'ens offset ofs'et offsets 'ofs,ets offside ,ofs'Id ogre OgR oh O ohh O oho Oh'O oi j ok Ok'E okay Ok'E ole Ol'E oliver alxvR onto antU oof Uf ooh U oops Ups opacity Op'AsxtY opera aprx operation ,apR'ESxn operations ,apR'ESxnz opportunity ,apRt'UnxtY opposite apxzxt optimization aptxmxz'ESxn opus Opxs orange orxnJ orc ork orchestra orkxstrx orcs orks ordinary 'ordxn,erY organization ,orgxnxz'ESxn orientation ,orYent'ESxn original R'iJxnxl os as ou U our WR ours WRz ourselves WRs'elvz outfit 'Wtf,it outlaw 'Wtl,o output 'Wtp,qt outside 'Wts'Id outta Wtx overhaul 'OvRh,ol overhead 'OvRh'ed overworld 'OvRw,Rld ow W owl Wl ownership 'OnRS,ip packaging pAkXJXN pah pa palace pAlxs palette pAlxt papa p'ap,u paperwork p'EpRw,Rk parade pR'Ed paradise p'erxd,Is parallax p'erxl,Aks parallel p'erxl,el paralyzed p'erxl,Izd parameter pR'AmxtR parameters pR'AmxtRz particular pRt'ikyxlR particularly p,art'ikyxlRlY partida part'Ydx pas paz paso pAsO pass pAs passe p,As'E passed pAst passer pAsR passes pAsxz passing pAsXN passport p'Asp,ort patrol pxtr'Ol pearl pRl peasant pezxnt pendulum penJxlxm percent pRs'ent perfect pRfXkt perfected pRf'ektXd perfecting pRf'ektXN perhaps pRh'Aps permanent pRmxnxnt permit pRm'it persistent pRs'istxnt pfft pft ph p'Y'EC pharaoh ferO phase fEz phew fyU phoenix fYnXks photograph f'Otxgr,Af phrase frEz physics fizXks pi pI piccolo p'ikxl,O pier pir pierre pY'er pilot pIlxt pilots pIlxts pirate pIrxt pirates pIrxts pizza pYtsx planet plAnxt planets plAnxts platform pl'Atf,orm platoon plxt'Un pleasant plezxnt please plYz poh pO police pxl'Ys policeman pxl'Ysmxn polite pxl'It politics p'alxt,iks polyhedron p,al,Yh'Ydrxn poor pUr population p,apyxl'ESxn portrait portrxt pos pas posed pOzd poser pOzR poses pOzxz posing pOzXN poss pos possession pxz'eSxn possibility p,asxb'ilxt,Y potato pxt'Et,O potential pxt'enSxl pou pU powerup p'WR,up powerups p'WR,ups pr p'Y'ar precise prXs'Is precisely prXs'IslY prefer prxf'R prefers prxf'Rz premier prem'ir prepare prYp'er prepared prYp'erd preparing prYp'erXN presence prezxns present prezxnt presentation pr,ezxnt'ESxn presented prYz'entXd presenting prXz'entXN presents prezxnts preserve prxz'Rv preset prYs'et president pr'ezxd,ent prevent prXv'ent priest prYst priestess prYstxs prima prYmx primary pr'Im,erY prioritize prI'orxt,Iz priority prI'orxtY prithee priDY private prIvxt procedural prxs'YJRxl procedure prxs'YJR proceed prxs'Yd process pr'as,es processes prasesxz processing prasesXN product pradxkt profile pr'Of,Il program pr'Ogr,Am progress pr'agr,es progressed prxgr'est promised pramxst pronto prantO propose prxp'Oz protocol pr'Otxk,al prototype pr'Otxt,Ip provide prxv'Id provider prxv'IdR psst pst puerto pw'ert,O pull pql pulled pqld pulling pqlXN punto p'Unt,O purpose pRpxs pyramid pirxmXd pyramids pirxmXdz python pITan qu kU quadratic kwadr'atXk quadruple kwadr'Upxl quai kY qualification kw,alxfxk'ESxn quarterback kw'ortRb,Ak quarterfinal kw,ortRf'Inxl quay kY que kyU queer kwir queries kwirYz query kwYrY queue kyU qui kY quiver kwivR rachel rECxl radar r'Ed,ar rampage r'Amp,EJ rapier rEpYR ratio r'ESY,O rea rE react rY'Akt read rYd readable rYdxbxl reality r,Y'Alxt,Y reas rYz reasoning rYzxnXN rebecca rxb'ekx recall r'Yk,ol receipt rXs'Yt recent rYsxnt recently rYsxntlY recharge rYC'arJ recipe resxpY reckon rekxn recognize r'ekxgn,Iz recommend r,ekxm'end recommended r,ekxm'endXd reconnaissance rYk'anxsxns record rekRd recorded rxk'ordXd recorder rXk'ordR recording rxk'ordXN records rekRdz rectangle rektANgxl referee r,efR'Y refill rYfXl refuse rXfy'Uz regenerate rYJ'enR,Et regeneration rYJ'enR'ESxn region rYJxn regular regyxlR reinforcements r,YXnf'orsmxnts relationship rYl'ESxnS,ip relative relxtXv relay r'Yl,E relays r'Yl,Ez released rYl'Yst reliable rXl'Ixbxl relic relXk religious rXl'iJxs rendered rendRd rendezvous r'andXv,U repair rXp'er replace r,Ypl'Es replaced r,Ypl'Est replaces rXpl'EsXz replacing rXpl'EsXN replay rYpl'E reply rXpl'I reporter rXp'ortR represent r,eprXz'ent reputation r,epyxt'ESxn requirement rXkw'Irmxnt requirements rXkw'Irmxnts rerun r'Yr'un res rEz rescue reskyU rescued reskyUd research rYs'RC reser rYzR reset rYs'et resolution r,ezxl'USxn resource rYsors resources rYsorsXz respawn rYsp'on respawned rYsp'ond respawning rYsp'onXN respawns rYsp'onz responsibility rYsp,ansxb'ilxtY responsible rYsp'ansxbxl restart rYst'art restaurant r'estR,ant resume rXz'Um resumes rXz'Umz resurrect r,ezR'ekt resurrection r,ezR'ekSxn retreat rYtr'Yt retry rYtr'I reverend revRxnd revolution r,evxl'USxn reward rXw'ord rhythm riDxm ridiculous rXd'ikyxlxs rifle rIfxl ringen riNxn rios rYOs river rivR roa rOx robert rabRt roger raJR rogue rOg romance rOm'Ans ronda randx ronin rOnXn roulette rUl'et routine rUt'Yn ruined rUxnd russia ruSx russian ruSxn sabotage s'Abxt,aZ sabre sEbR sacred sEkrxd sacrifice s'Akrxf,Is safely sEflY safety sEftY salamander s,Alxm'AndR samurai s'Amqr,I sana sanx sanctuary s'ANkCU,erY sapphire sAfIR sarcophagus sark'afxgxs saturday sAtRdY satyr sAtR sayonara s,Ixn'arx says sez scabbard skAbRd scenery sYnRY sceptre septR schlie SlY screenshot skr'YnS,at screenshots skr'YnS,ats scythe sID se sE sean Son secondary s'ekxnd,erY secret sYkrxt secretary s'ekrxt,erY secrets sYkrxts secure sXky'qr secured sXky'qrd segundo s,eg'qnd,O semifinal s,emYf'Inxl semifinals s,emYf'Inxlz senator senxtR senior sYnyR sensei s'ens,E sensitivity s,ensXt'ivXtY separate seprxt separated s'epR,EtXd separates s'epR,Ets separating s'epR,EtXN september sept'embR sequence sYkwxns sera sirx sergeant sarJxnt series sirYz seventeen s'evxnt'Yn sexual sekSUxl sh S shaman SEmxn she'd SYd she'll SYl she's SYz shh S shoe SU shoes SUz shoo SU should've Sqdxv shouldn't Sqdxnt shower SWR shuriken S'qrXk,en sica sYkx sie sY sighs sIz simon sImxn simulation s,imyxl'ESxn simultaneously s,Imxlt'EnYxslY sind sind singer siNR singleplayer s'iNgxlpl,ER sino sInO situation s,iCU'ESxn skateboard sk'Etb,ord skeletons skelxtxnz skiing skYXN smooth smUD snapshot sn'ApS,at soccer sakR society sxs'IxtY software s'oftw,er solar sOlR soldier sOlJR soldiers sOlJRz solo s'Ol,O soma sOma someone s'umw,un somewhere s'umw,er son sun sons sunz sophie sOfY sorcerer sorsRR sorceress sorsRxs sorta sortx soul sOl souls sOlz sous sUz southeast s,WT'Yst southern suDRn southwest s,WTw'est spaceship sp'EsS,ip species spYSYz specifications sp,esxfxk'ESxnz spectre spektR speedrun sp'Ydr,un spellbook sp'elb,qk sphere sfir spirit spirxt spirits spirXts spiritual sp'irXC,Uxl ss 'es'es st strYt sta stu stalemate st'Elm,Et stamina stAmxnx standard stAndRd starfighter st'arf,ItR statement stEtmxnt statue st'AC,U stealth stelT stephen stYvxn stereo st'erY,O stomach stumxk stubborn stubRn studies studYz study studY studying studYXN submarine s'ubmR,Yn submit sxbm'it sugar SqgR suggest sxJ'est suggested sxJ'estXd suite swYt suited sUtXd summoned sumxnd summoner sumxnR summoners sumxnRz sunset s'uns,et sunshine s'unS,In superb sqp'Rb superbly sUpRblY supercharger s'UpRC,arJR supernova s,UpRn'Ovx surface sRfxs surprise sRpr'Iz surrender sR'endR surveillance sRv'Elxns survey sRv'E suspects sxsp'ekts swamp swamp swap swap sweetheart sw'Yth,art sword sord swords sordz sync siNk synthesized s'inTXs,Izd tada txd'a tal tal tales tElz talisman tAlXsmxn tally tAlY tangent tAnJxnt tangents tAnJxnts tattoo t,At'U tatu t,at'U tears tirz teleport t'elxp,ort teleporter t'elxp,ortR teleporting t'elxp,ortXN television t'elxv,iZxn temporary t'empR,erY terra t'er,a terrain tR'En terrific tR'ifXk territory t'erXt,orY th t'Y'EC that'd DAtXd that'll DAtxl the -Dx theater TYxtR theatre TYxtR thee DY themselves Dems'elvz theory TirY therapy TerxpY there'll Derxl therefore D'erf,or they're Der thirteenth T'Rt'YnT thirtieth TRtYxT thither TiDR thomas tamxs thou DW throughout TrU'Wt thursday T'Rzd,E thy DI tier tYr tiger tIgR timpani t'impxn,Y titan tItxn titans tItxnz to -tU toa tOa toby tObY today txd'E todo t,Ud'U todos t,Ud'Uz tokyo t'OkY,O tomato txm'Et,O tomb tUm tomorrow txm'ar,O ton tun toned tOnd toner tOnR tones tOnz tongue tuN tonight txn'It tony tOnY topaz t'Op,Az torpedo torp'Yd,O touche tUS touched tuCt touches tuCxz touching tuCXN tough tuf tournament tqrnxmxnt tow tO tower tWR transfer trAnsf'R transform trAnsf'orm transformed trAnsf'ormd transition trAnz'iSxn transitions trAnz'iSxnz translate trAnzl'Et translation trAnzl'ESxn transmission trAnsm'iSxn transport trAnsp'ort travel trAvxl tre trE trees trYz tri trI triangle tr'I,ANgxl triangles tr'I,ANgxlz trois twa trombone tramb'On trophy trOfY ts t'Y'es tsk tsk tuesday tUzdY turbocharger t'RbOC,arJR tv t'Yv'Y twentieth twentYxT tyres tIRz ugh ug uh u uhh u ui y'U'I uk y,Uk'E ukulele y,Ukxl'ElY ula yUlx um um umm um umpire 'ump,IR una Unx unable xn'Ebxl unauthorized xn'oTR,Izd unbelievable ,unbxl'Yvxbxl uncle uNkxl unclear xnkl'ir uncomfortable xnk'umfRtxbxl uncommon xnk'amxn underneath ,undRn'YT understand ,undRst'And understood ,undRst'qd underwear 'undRw,er undetected ,undXt'ektXd unhappy xnh'ApY unicorn y'UnXk,orn uniform y'Unxf,orm uniforms y'Unxf,ormz union yUnyxn unit yUnxt united yUn'ItXd unites yUn'Its units yUnxts unknown xnn'On uno xn'O untangling xnt'ANlXN upset xps'et upstairs xpst'erz uri yRY usa y,U,es'E use yUz useful yUsfxl usually yUZxwxlY uv y'Uv'Y uy UY vacation vEk'ESxn valley vAlY valuable vAlyxbxl vegas vEgxs vehicle vYhXkxl vehicles vYhXkxlz velocity vxl'asxtY verification v,erxfxk'ESxn vers vRs vertex v'Rt,eks very verY vibration vIbr'ESxn video vidYO villain vilxn villains vilxnz violin vIxl'in visit vizXt visual viZxwxl vocabulary vOk'Abyxl,erY voila vwal'a volcano valk'EnO volume valyUm voodoo v'Ud,U vous vU vs v'Y'es wad wad wading wEdXN wah wa wal wol wales wElz walla wola wanna wanx warehouse w'erh,Ws warrant worxnt warrior worYR warriors worYRz wasn't wazxnt waste wEst wasted wEstXd wasting wEstXN we'd wYd we'll wYl wednesday wenzdY weekend w'Yk,end werewolf w'erw,qlf what wut what'll wutxl what're wutR what's wuts whee wY whenever wen'evR whew hyU whoa wO whole hOl whoo wU whoosh wqS whore hor wieder wYdR wind wind winding wIndXN winds windz wisdom wizdxm woah wO woman wqmxn women wimxn won't wOnt woo wU woohoo w'Uh,U wore wor wormhole w'Rmh,ol worn worn worthy wRDY would've wqdxv wouldn't wqdxnt wound wUnd wounds wUndz wow wW wrestling reslXN wy wE wyvern wIvRn wyverns wIvRnz xbox 'eksb,aks xylophone z'Ilxf,On y'all yol yadda yadx yahoo y'ah,U yarr yar yay yE ye yY yeah yA yeehaw y'Yh,o yikes yIks yoohoo y'Uh,U younger yuNgR your -yor yours yqrz yourself yRs'elf yourselves yqrs'elvz yow yW zaman zEmxn zzz z`;
const SOUND = { p: 'P', b: 'B', t: 'T', d: 'D', k: 'K', g: 'G', C: 'CH', J: 'JH', f: 'F', v: 'V', T: 'TH', D: 'DH', s: 'S', z: 'Z', S: 'SH', Z: 'ZH', h: 'HH', m: 'M', n: 'N', N: 'NG', l: 'L', r: 'R', w: 'W', y: 'Y', a: 'AA', A: 'AE', u: 'AH', o: 'AO', W: 'AW', x: 'AX', I: 'AY', e: 'EH', R: 'ER', E: 'EY', i: 'IH', X: 'IX', Y: 'IY', O: 'OW', j: 'OY', q: 'UH', U: 'UW' };
// words said in two ways: when the word before or the word after is one of these, the second way
const EITHER = {
  live: ['to we you they i can will must long who shall not would could should may might people still never cannot can\'t don\'t', '', 'L IH1 V'],
  lives: ['he she it who that she still', 'in on here there at by with alone among', 'L IH1 V Z'],
  use: ['the no any of some what a good much for in', '', 'Y UW1 S'],
  close: ['', 'the your my his her its it that this all those these our them ranks', 'K L OW1 Z'],
  read: ['have has had i\'ve you\'ve we\'ve they\'ve was were been be already', '', 'R EH1 D'],
  bow: ['', 'before down to', 'B AW1'],
  wind: ['', 'up down it the your', 'W AY1 N D'],
  tear: ['single one every last shed', '', 'T IH1 R'],
  excuse: ['no an the any your my that poor lame good what', '', 'IX0 K S K Y UW1 S'],
  record: ['to will can we you must let\'s', '', 'R IX0 K AO1 R D'],
  object: ['i to we you', '', 'AX0 B JH EH1 K T'],
  separate: ['to we will can must don\'t', '', 'S EH1 P ER0 EY2 T'],
};
// words that carry no weight in a sentence
const SMALL = new Set('a an the and or but nor of to in on at by for from with as is am are was were be been being have has had do does did will would shall should can could may might must i me my you your he him his she her it its we us our they them their this that these those there than then if so into onto upon'.split(' '));
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const LARGE = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']];
const ORDINAL = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const SHORT = { mr: 'mister', mrs: 'missus', ms: 'miz', dr: 'doctor', st: 'saint', mt: 'mount', jr: 'junior', sr: 'senior', lt: 'lieutenant', sgt: 'sergeant', capt: 'captain', vs: 'versus', etc: 'et cetera', ok: 'okay' };
const UNITS = { m: 'meter', km: 'kilometer', cm: 'centimeter', mm: 'millimeter', ft: 'foot', s: 'second', sec: 'second', secs: 'second', ms: 'millisecond', min: 'minute', mins: 'minute', h: 'hour', hr: 'hour', hrs: 'hour', g: 'gram', kg: 'kilogram', lb: 'pound', lbs: 'pound', mph: 'mile an hour', kph: 'kilometer an hour', kmh: 'kilometer an hour', 'km/h': 'kilometer an hour', '°': 'degree', '°c': 'degree', '°f': 'degree' };
const COINS = { $: 'dollar', '£': 'pound', '€': 'euro' }, SIGNS = { '#': 'number', '&': 'and', '@': 'at', '=': 'equals', '+': 'plus', '×': 'times' };
const LETTERS = { a: 'EY1', b: 'B IY1', c: 'S IY1', d: 'D IY1', e: 'IY1', f: 'EH1 F', g: 'JH IY1', h: 'EY1 CH', i: 'AY1', j: 'JH EY1', k: 'K EY1', l: 'EH1 L', m: 'EH1 M', n: 'EH1 N', o: 'OW1', p: 'P IY1', q: 'K Y UW1', r: 'AA1 R', s: 'EH1 S', t: 'T IY1', u: 'Y UW1', v: 'V IY1', w: 'D AH1 B AX0 L Y UW0', x: 'EH1 K S', y: 'W AY1', z: 'Z IY1' };
// capitals that are read out letter by letter though they have a vowel
const SPELLED = new Set('AI KO ID UFO CPU GPU USA UK EU FBI CIA DIY ETA ATM AFK IOU VIP OP IQ PVE AOE UI USB AC NYC OMG ASAP EMP IRL'.split(' '));
// words that are drawn out in a shout and end up with letters to spare: Nooo! Goooal!
const DRAWN = new Set('no go so hello stop goal please what wait win run yes game fight help fire yeah hey hi bye boss die move jump behold attack victory winner run dragon nah more come on all right ready'.split(' '));
// what names of things, places and warriors are made of: a word of two of these, such as Stormcaller, is said as the two
const PARTS = new Set('arrow ash axe back ball bane barn battle bear beard bearer beast bell berry bird bite black blade blast blood blue boar board boat bolt bomb bone book born bound box branch break breath bridge bright bring bringer brook bull burg burn call camp candle cast cat cave clad claw cliff cloak cloud coast copper craft crow crown crush crystal cyber dale dance dancer dark day death deep demon dog doom door down dragon dread drive drum dust eagle earth east eye fall fang farm field fighter finder fire fish fist flame flesh flower fly folk foot force ford forge fort frost fury game gate gem ghost glass glen god gold grand grass grave green grey grim grip guard gun gut hammer hand haven hawk head heart heaven hell helm hide high hill hold hole hood horn horse hound house howl hunger hunt hyper ice iron isle jet jump keep key kill king lake lamp land lantern leaf life light lightning line lion lock lord low lust make man mark marsh mask master meadow mega men mill mind mine mirror missile moon moss mud nano night north oak out over pack path peak pine pipe play point pool port powder power queen quick rage rain rat raven red reef ride rider ring river road roar robot rock rocket room root rose run sail sand scale score scream sea seeker shadow shape sharp shell shield shift ship shooter shop shore shot side silent silver singer skin skull sky slay smith snake sniper snow song soul south space speed spell spider spine spirit spring star stead steel stick sting stinger stone stop storm strike summer sun super swamp swift sword tail thirst thorn thunder tide tiger time tooth torch touch tower town tree tusk ultra under vale ville vine walk walker wall war warp watch water wave way weaver weed well west whisper white wind wing winter witch wolf wood word work world wrath wright yard'.split(' '));
const VOWEL = /^(AA|AE|AH|AO|AW|AX|AY|EH|ER|EY|IH|IX|IY|OW|OY|UH|UW|YU)/;
const LIGHT = { AE: 'AX', AA: 'AX', EH: 'AX', AO: 'AX', AH: 'AX', IH: 'IX' }; // what becomes of a vowel with no stress
// other people's ARPAbet, in the sounds there are here
const ALSO = { AXR: 'ER0', EL: 'AX0 L', EM: 'AX0 M', EN: 'AX0 N', WH: 'W', UX: 'UW1', NX: 'N', H: 'HH' };

let byLetter = null, said = null, stresses = null;
function ready() {
  if (byLetter) return;
  const read = (s) => [...s].map((c) => CLASS[c] ?? c).join('');
  byLetter = {};
  for (const line of RULES.split('\n')) {
    const [, before, key, after, out] = /^(.*?)\[(.+?)\](.*?)=(.*)$/.exec(line);
    (byLetter[key[0]] ??= []).push({ before: before && new RegExp(`${read(before)}$`), key, after: after && new RegExp(`^${read(after)}`), out: out ? out.split(' ') : [] });
  }
  stresses = STRESS.split(' ').map((x) => {
    const [, begins, ends, n, at] = /^(?:([a-z]+)-|-([a-z]+))(\d?)([a-d])$/.exec(x);
    return { begins, ends, n: +n, at: 'abcd'.indexOf(at) };
  });
  said = new Map();
  const list = SAID.split(' ');
  for (let i = 0; i < list.length; i += 2) said.set(list[i], list[i + 1]);
}
/** The sounds of a listed word, or undefined. */
function listed(w) {
  const code = said.get(w);
  if (typeof code !== 'string') return code;
  const out = [], marked = /['-]/.test(code);
  let mark = marked ? 0 : 1;
  for (const c of code) {
    if (c === '-') continue;
    if (c === "'" || c === ',') mark = c === ',' ? 2 : 1;
    else if (VOWEL.test(SOUND[c])) {
      out.push(SOUND[c] + mark);
      mark = 0;
    } else out.push(SOUND[c]);
  }
  said.set(w, out);
  return out;
}
/** A word by the rules alone: its sounds, the stressed vowel marked. */
function sounded(word) {
  const s = ` ${word.toUpperCase().replace(/[^A-Z]/g, '')} `, out = [];
  for (let i = 1; i < s.length - 1;) {
    const L = s.slice(Math.max(0, i - 24), i), R = s.slice(i, i + 32), rule = byLetter[s[i]]?.find((r) => R.startsWith(r.key) && (!r.before || r.before.test(L)) && (!r.after || r.after.test(R.slice(r.key.length))));
    if (rule) out.push(...rule.out);
    i += rule?.key.length ?? 1;
  }
  // two of a consonant are one, "tch" is ch and "dge" is j, and an r after an er is already said
  const p = out.filter((x, i) => !(x === out[i + 1] && !VOWEL.test(x)) && !(x === 'T' && out[i + 1] === 'CH') && !(x === 'D' && out[i + 1] === 'JH') && !(x === 'R' && out[i - 1] === 'ER'));
  p.forEach((x, i) => { if (x === 'IY' && p[i + 1] === 'R') p[i] = 'IH'; });
  const v = p.flatMap((x, i) => (VOWEL.test(x) ? [i] : [])), w = word.toLowerCase(), n = v.length;
  let at = Math.max(0, n < 3 ? 0 : n - 3);
  if (n > 1) for (const r of stresses) {
    const k = r.begins ? r.at : n - 1 - r.at;
    if ((r.n && r.n !== Math.min(5, n)) || k < 0 || k >= n || !(r.begins ? w.startsWith(r.begins) : w.endsWith(r.ends))) continue;
    at = k;
    break;
  }
  // a vowel that is always light passes the stress on to its neighbour
  const light = (k) => /^(AX|IX)$/.test(p[v[k]]);
  for (let d = 1, from = at; light(at) && d < n; d++) at = [from + d, from - d].find((k) => k >= 0 && k < n && !light(k)) ?? at;
  return p.map((x, i) => (!VOWEL.test(x) ? x : i === v[at] ? `${{ AX: 'AH', IX: 'IH' }[x] ?? x}1` : `${n > 1 ? LIGHT[x] ?? x : x}0`));
}
const end = (p) => p.at(-1).replace(/\d$/, '');
const HISS = ['S', 'Z', 'SH', 'ZH', 'CH', 'JH'], DUMB = ['P', 'T', 'K', 'F', 'TH', 'S', 'SH', 'CH'];
const withS = (p) => [...p, ...(HISS.includes(end(p)) ? ['IX0', 'Z'] : [DUMB.includes(end(p)) ? 'S' : 'Z'])];
/** The sounds of a word: from the list, from the list with an ending taken off, or by the rules. */
export function soundsOf(word) {
  ready();
  const w = word.toLowerCase().replace(/’/g, "'"), known = listed(w);
  if (known) return known;
  if (/.'s$/.test(w)) return withS(soundsOf(w.slice(0, -2)));
  // an ending comes off a listed word of three letters or more: of the shorter ones, "lo" is not in "losing"
  const stem = (re, ...tries) => {
    const m = re.exec(w);
    return m && tries.map((t) => listed(m[1] + t)).find(Boolean);
  };
  let p;
  if ((p = stem(/^(.{3,}?)s$/, ''))) return withS(p);
  if ((p = stem(/^(.{3,})es$/, '', 'e'))) return withS(p);
  if ((p = stem(/^(.{3,})ed$/, '', 'e') ?? stem(/^(.{2,}?([^aeiou]))\2ed$/, ''))) return [...p, ...('TD'.includes(end(p)) ? ['IX0', 'D'] : [DUMB.includes(end(p)) ? 'T' : 'D'])];
  if ((p = stem(/^(.{3,})ing$/, '', 'e') ?? stem(/^(.{2,}?([^aeiou]))\2ing$/, ''))) return [...p, 'IX0', 'NG'];
  if ((p = stem(/^(.{3,})er$/, '', 'e') ?? stem(/^(.{2,}?([^aeiou]))\2er$/, ''))) return [...p, 'ER0'];
  if ((p = stem(/^(.{3,})ly$/, ''))) return [...(end(p) === 'L' ? p.slice(0, -1) : p), 'L', 'IY0'];
  for (let i = w.length - 3; i > 2; i--) {
    const last = w.slice(i);
    if (PARTS.has(w.slice(0, i)) && part(last)) return [...soundsOf(w.slice(0, i)), ...(/^m[ae]n$/.test(last) ? ['M', 'AX0', 'N'] : soundsOf(last).map((x) => x.replace('1', '2')))];
  }
  return sounded(w);
}
/** Whether a word is one of PARTS, or one with an ending: caller, maker, shifters. */
const part = (w) => PARTS.has(w) || [w.replace(/s$/, ''), w.replace(/(er|ed|ing)s?$/, ''), w.replace(/(er|ed|ing)s?$/, 'e'), w.replace(/(.)\1(er|ed|ing)s?$/, '$1')].some((x) => x !== w && PARTS.has(x));

/** A whole number (its digits) in words, or digit by digit when it starts with a zero or is too long to say. */
function number(digits) {
  if (digits.length > 15 || /^0\d/.test(digits)) return [...digits].map((d) => (d === '0' ? 'oh' : ONES[+d]));
  const say = (n) => {
    if (n < 20) return [ONES[n]];
    if (n < 100) return [TENS[Math.floor(n / 10) - 2], ...(n % 10 ? [ONES[n % 10]] : [])];
    const [size, name] = n < 1000 ? [100, 'hundred'] : LARGE.find(([s]) => n >= s);
    return [...say(Math.floor(n / size)), name, ...(n % size ? say(n % size) : [])];
  };
  return say(Number(digits));
}
/** A number and what is written with it: 3rd, 50%, 2x, 1:05.3, $5, 1,000. `before`: the word before it. */
function figures({ sign, coin, num, clock, point, nth, sort }, before) {
  const digits = num.replace(/,/g, ''), n = Number(digits), out = sign ? [sign === '+' ? 'plus' : 'minus'] : [], many = (unit, of = n) => (of === 1 ? unit : unit === 'foot' ? 'feet' : `${unit}s`);
  if (clock) { // a time of day, or of a race: 1:05.3 is one oh five point three
    const rest = clock.slice(1).split(':'), at = /^(at|by|until|till|before|after|around|past|from)$/.test(before ?? '');
    if (rest.length === 1 && rest[0] === '00') out.push(...number(digits), at ? "o'clock" : many('minute'));
    else if (rest.length === 1 && n === 0 && !point) out.push(...number(String(+rest[0])), many('second', +rest[0]));
    else out.push(...(n ? number(digits) : []), ...rest.flatMap((x) => (x === '00' ? ['oh', 'oh'] : number(x))));
  } else if (/^(in|since|year|of|from|until|by)$/.test(before ?? '') && /^(1[1-9]|20)\d\d$/.test(num) && !point && !coin && n % 1000 > 9) { // a year
    out.push(...number(digits.slice(0, 2)), ...(n % 100 ? number(digits.slice(2)) : ['hundred']));
  } else out.push(...number(digits));
  if (coin) {
    out.push(many(COINS[coin]));
    if (/^\.\d\d$/.test(point ?? '') && +point.slice(1)) out.push(...number(String(+point.slice(1))));
  } else if (point) for (const p of point.slice(1).split('.')) out.push('point', ...[...p].map((d) => (d === '0' ? 'oh' : ONES[+d])));
  if (nth) {
    const last = out.pop();
    out.push(ORDINAL[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`));
  }
  if (sort) out.push(...{ '%': ['percent'], x: ['times'], by: ['by'], '-': ['to'], '/': ['out', 'of'] }[sort]);
  return out;
}

const R_COLOUR = { AA: 'AAR', AE: 'EHR', EH: 'EHR', EY: 'EHR', IH: 'IHR', IY: 'IHR', AO: 'AOR', OW: 'AOR', UH: 'UHR', UW: 'UHR' };
/** ARPAbet to the synthesizer's sounds: [name, stress], a light "ah" by itself, and vowels coloured by an r after them. */
function phones(list) {
  const out = [], all = list.flatMap((x) => (Object.hasOwn(ALSO, x.replace(/\d$/, '')) ? ALSO[x.replace(/\d$/, '')].split(' ') : [x]));
  for (let i = 0; i < all.length; i++) {
    let [, n, s] = /^([A-Z]+)(\d?)$/.exec(all[i]) ?? [];
    if (!n || n === 'SIL' || !Object.hasOwn(PHONES, n)) throw new Error(`speech: "${all[i]}" is not a sound (ARPAbet, such as F AY1 N AX0 L: ${Object.keys(PHONES).filter((x) => x.length < 3).join(' ')}; 1 marks the stressed vowel)`);
    s = s === '' ? (VOWEL.test(n) ? 0 : null) : +s;
    if (n === 'AH' && s === 0) n = 'AX';
    if (n === 'AX') s = 0;
    const next = all[i + 1];
    if (next === 'R' && R_COLOUR[n] && !/\d$/.test(all[i + 2] ?? '')) {
      n = R_COLOUR[n];
      i++;
    } else if (n === 'Y' && /^UW/.test(next ?? '')) {
      n = 'YU';
      s = +(next.slice(2) || 0);
      i++;
    }
    out.push([n, s]);
  }
  return out;
}

const LIGATURES = { æ: 'ae', œ: 'oe', ø: 'o', ß: 'ss', ł: 'l', đ: 'd', ð: 'th', þ: 'th', ı: 'i' };
/** Lower case, plain letters and a straight apostrophe. */
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[æœøßłđðþı]/g, (c) => LIGATURES[c]).replace(/’/g, "'");
const TOKEN = new RegExp([
  String.raw`\{(?<given>[^}]*)\}`, // sounds
  String.raw`(?<initials>(?<!\p{L})(?:\p{L}\.){2,})`, // U.S.A.
  String.raw`(?<word>\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*)`,
  String.raw`(?<sign>(?<![\p{L}\d])[-−+])?(?<coin>[$£€])?(?<num>\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?<clock>(?::\d\d(?!\d))+)?(?<point>(?:\.\d+)+)?(?:(?<nth>st|nd|rd|th)(?!\p{L})|(?<percent>\s?%)|(?<by>[x×](?=\d))|(?<times>[x×](?!\p{L}))|(?<to>[-–](?=\d))|(?<of>\/(?=\d)))?`,
  String.raw`(?<symbol>[&@=+×]|#(?=\d))`,
  String.raw`(?<stop>[.?!,;:…—–()\n]+|\s--?\s)`,
].join('|'), 'giu');

/**
 * A line of dialogue as words to say: [{ text, from, to (its letters in the line), word, phones, small (a word with no
 * weight), end ('', ',', '.', '?' or '!'), stretch (how drawn out: "Nooo!") }]. Numbers are said with what belongs to
 * them ("3rd", "x2", "50%", "100m", "1:05.3", "$5"), letters are spelled out in "HP" and "Press X", and a word like "live"
 * goes by its neighbours. `names`: how words of your own are said, { Zhan: 'ZH AA1 N' }; braces around the sounds do
 * the same in the line itself.
 */
export function wordsOf(line, names) {
  ready();
  line = String(line ?? '');
  const own = new Map(Object.entries(names ?? {}).map(([k, v]) => [fold(k), String(v).trim().split(/\s+/)]));
  const loud = !/\p{Ll}/u.test(line), out = [];
  const put = (words, from, to, list, more) => {
    for (const w of words) out.push({ text: line.slice(from, to), word: w, from, to, phones: phones(list ?? soundsOf(w)), small: !list && SMALL.has(w), end: '', ...more });
  };
  const letters = (s) => [...s].flatMap((c, i, all) => LETTERS[c].replace('1', i === all.length - 1 ? '1' : '2').split(' '));
  TOKEN.lastIndex = 0;
  let m;
  while ((m = TOKEN.exec(line))) {
    const g = m.groups, from = m.index, to = from + m[0].length, before = out.at(-1), start = !before || !!before.end;
    if (g.given != null) {
      if (g.given.trim()) put(['{}'], from, to, g.given.trim().split(/\s+/));
    } else if (g.initials) put(['{}'], from, to, letters(fold(g.initials).replace(/[^a-z]/g, '')));
    else if (g.word) {
      const w = fold(g.word), after = line.slice(to);
      if (own.has(w)) put([w], from, to, own.get(w));
      else if (/.'s$/.test(w) && own.has(w.slice(0, -2))) put([w], from, to, withS(own.get(w.slice(0, -2))));
      else if (w === 'x' && /^\d/.test(after)) put(['times'], from, to);
      else if (w === 'n' && /['’]/.test(line[from - 1]) && /['’]/.test(after[0])) put(['and'], from, to); // rock 'n' roll
      else if (/^[a-z]$/.test(w)) {
        // a letter, but for the words "a" and "I": "A dragon!" has the word, "Press A" and "A or B" the letter
        const article = w === 'a' && /^\s+\p{L}/u.test(after) && (start ? !/^\s+(to|or|and|is|button|key)\b/i.test(after) : g.word === 'a' || loud);
        if (article || w === 'i') put([w], from, to);
        else put(['{}'], from, to, letters(w));
      } else if (Object.hasOwn(SHORT, w)) {
        put(SHORT[w].split(' '), from, to);
        if (after[0] === '.' && w !== 'etc' && /^\.\s*[\p{L}\d]/u.test(after)) TOKEN.lastIndex++; // the point of "Mr." is no stop
      } else if (said.has(w)) put([w], from, to);
      else if (/^\p{Lu}{2,4}s$/u.test(g.word) && (!/[aeiouy]/.test(w) || SPELLED.has(g.word.slice(0, -1)))) put(['{}'], from, to, withS(letters(w.slice(0, -1)))); // NPCs
      else if (/^[a-z]{2,5}$/.test(w) && (!/[aeiouy]/.test(w) || SPELLED.has(g.word)) && !/(.)\1\1/.test(w)) put(['{}'], from, to, letters(w));
      else if (/(.)\1\1/.test(w)) { // drawn out: as the word it is, or with the run taken down to two of e and o and one of any other letter
        const one = w.replace(/(.)\1\1+/g, '$1'), two = w.replace(/(.)\1\1+/g, '$1$1'), known = (x) => DRAWN.has(x) || said.has(x);
        put([known(one) ? one : known(two) ? two : w.replace(/(.)\1\1+/g, (run, c) => ('eo'.includes(c) ? c + c : c))], from, to, undefined, { stretch: Math.min(2.6, 1 + 0.22 * (w.length - one.length)) });
      } else put([w], from, to);
    } else if (g.num) {
      const sort = g.percent ? '%' : g.times ? 'x' : g.by ? 'by' : g.to ? '-' : g.of ? '/' : '';
      put(figures({ ...g, sort }, start ? null : before.word), from, to);
      // 100m, 30 s, 200 km/h: a unit after its number. One letter counts only in small letters: 5G and 3D are letters
      const unit = !sort && !g.nth && !g.coin && /^\s?(km\/h|°[CF]?|\p{L}+)(?![\p{L}\d])/u.exec(line.slice(to)), name = unit && (unit[1].length > 1 ? unit[1].toLowerCase() : unit[1]);
      if (name && Object.hasOwn(UNITS, name)) {
        const [first, ...rest] = UNITS[name].split(' '), one = /^0*1$/.test(g.num) && !g.point;
        put([one ? first : first === 'foot' ? 'feet' : `${first}s`, ...rest], to + unit[0].length - unit[1].length, to + unit[0].length);
        TOKEN.lastIndex = to + unit[0].length;
      }
    } else if (g.symbol) put([SIGNS[g.symbol]], from, to);
    else if (before) before.end = /\?/.test(g.stop) ? '?' : /!/.test(g.stop) ? '!' : /[.…]/.test(g.stop) ? '.' : before.end || ',';
  }
  if (!out.length) return out;
  if (!out.at(-1).end || out.at(-1).end === ',') out.at(-1).end = '.';
  const near = (x, list) => !!x && list.split(' ').includes(x.word);
  out.forEach((x, i) => {
    const way = Object.hasOwn(EITHER, x.word) && !own.has(x.word) && EITHER[x.word];
    if (way && (near(out[i - 1]?.end ? null : out[i - 1], way[0]) || near(x.end ? null : out[i + 1], way[1]))) x.phones = phones(way[2].split(' '));
    // "the" before a vowel is "thee"
    if (x.word === 'the' && VOWEL.test(out[i + 1]?.phones[0]?.[0] ?? '') && out[i + 1].phones[0][0] !== 'YU') x.phones = [['DH', null], ['IY', 0]];
    if (x.small) x.phones = x.phones.map(([n, s]) => [n, s === null ? null : 0]);
  });
  // a phrase of nothing but small words leans on its last
  for (let a = 0; a < out.length;) {
    let z = a;
    while (!out[z].end) z++;
    const all = out.slice(a, z + 1);
    if (all.every((x) => x.small)) {
      const p = out[z].phones, k = p.findIndex(([, s]) => s !== null);
      if (k >= 0) out[z] = { ...out[z], small: false, phones: p.map(([n, s], i) => (i === k ? [n === 'AX' ? 'AH' : n, 1] : [n, s])) };
    }
    a = z + 1;
  }
  return out;
}
