// spelling.mjs: how English words are said. Spelling-to-sound rules for any word, and a list of the common words they
// get wrong. For speech.mjs, which needs sounds and stress, not letters.
//
//   wordsOf('Final lap!')   // [{ text: 'Final', from: 0, to: 5, phones: [['F', null], ['AY', 1], ...], small, end }, ...]
//   wordsOf('Meet {ZH AA1 N}.')   // braces say how a name is said: ARPAbet, 1 on the stressed vowel
//
// The rules are the US Naval Research Laboratory's (Elovitz and others, 1976: a work of the US government), as written
// out in greg-kennedy/p5-NRL-TextToPhoneme (public domain). The pronunciations in the list are from the CMU
// Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved. Redistribution and use
// in source and binary forms, with or without modification, are permitted provided that the above copyright notice is
// kept. THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY "AS IS" WITHOUT ANY WARRANTY.

// before[letters]after=sounds. In the contexts: # one or more vowels, : any consonants, ^ one consonant, . a voiced one,
// + e, i or y, % a common ending, & a hissing sound, @ a sound that u follows without a y, a space the word's edge
const RULES = `[A] =AX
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
const SAID = `a AX0,about AH0 B AW1 T,above AH0 B AH1 V,abra AA1 B R AH0,abs EY1 B IY1 EH1 S,acceptance AE0 K S EH1 P T AH0 N S,access AE1 K S EH2 S,achievement AH0 CH IY1 V M AH0 N T,across AH0 K R AO1 S,action AE1 K SH AH0 N,actions AE1 K SH AH0 N Z,active AE1 K T IH0 V,actual AE1 K CH AH0 W AH0 L,ada EY1 D AH0,adapter AH0 D AE1 P T ER0,adaptive AH0 D AE1 P T IH0 V,additional AH0 D IH1 SH AH0 N AH0 L,advance AH0 D V AE1 N S,aga AA1 G AH0,ago AH0 G OW1,ah AA1,ahead AH0 HH EH1 D,aho AA1 HH OW0,ai AY1,aka AA1 K AH0,ala AE1 L AH0,aliens EY1 L IY0 AH0 N Z,alive AH0 L AY1 V,allan AE1 L AH0 N,allies AE1 L AY0 Z,allin AH0 L IH1 N,allow AH0 L AW1,ally AE1 L AY0,alpha AE1 L F AH0,alto AE1 L T OW0,always AO1 L W EY2 Z,ama EY2 EH2 M EY1,amazing AH0 M EY1 Z IH0 NG,ambient AE1 M B IY0 AH0 N T,amin AA0 M IY1 N,ammunition AE2 M Y AH0 N IH1 SH AH0 N,among AH0 M AH1 NG,amulet AE1 M Y AH0 L AH0 T,ana AA1 N AH0,anchor AE1 NG K ER0,ancient EY1 N CH AH0 N T,and AX0 N D,android AE1 N D R OY2 D,animal AE1 N AH0 M AH0 L,another AH0 N AH1 DH ER0,answer AE1 N S ER0,answers AE1 N S ER0 Z,antes AE1 N T IY0 Z,anybody EH1 N IY0 B AH0 D IY0,anything EH1 N IY0 TH IH2 NG,ap EY2 P IY1,api EY2 P IY2 AY1,appear AH0 P IH1 R,append AH0 P EH1 N D,apples AE1 P AH0 L Z,applied AH0 P L AY1 D,apply AH0 P L AY1,approach AH0 P R OW1 CH,ara AE1 R AH0,archer AA1 R CH ER0,archive AA1 R K AY2 V,aren't AA1 R AH0 N T,arena ER0 IY1 N AH0,arguments AA1 R G Y AH0 M AH0 N T S,ari AA1 R IY0,armour AA1 R M ER0,around ER0 AW1 N D,array ER0 EY1,arrow AE1 R OW0,arrows AE1 R OW0 Z,asa AA1 S AH0,assassin AH0 S AE1 S AH0 N,assembly AH0 S EH1 M B L IY0,assets AE1 S EH2 T S,assist AH0 S IH1 S T,asteroid AE1 S T ER0 OY2 D,attachment AH0 T AE1 CH M AH0 N T,attack AH0 T AE1 K,attempt AH0 T EH1 M P T,attract AH0 T R AE1 K T,attribute AE1 T R AH0 B Y UW2 T,attributes AE1 T R AH0 B Y UW2 T S,au OW1,audio AA1 D IY0 OW2,aus AW1 Z,auto AO1 T OW0,automatically AO2 T AH0 M AE1 T IH0 K L IY0,aux OW1,av EY2 V IY1,available AH0 V EY1 L AH0 B AH0 L,avant AH0 V AA1 N T,avoid AH0 V OY1 D,awesome AA1 S AH0 M,axe AE1 K S,ba B IY2 EY1,backend B AE2 K EH1 N D,backward B AE1 K W ER0 D,balance B AE1 L AH0 N S,baseball B EY1 S B AO1 L,battleship B AE1 T AH0 L SH IH2 P,bc B IY2 S IY1,beacon B IY1 K AH0 N,bear B EH1 R,beautiful B Y UW1 T AH0 F AH0 L,beauty B Y UW1 T IY0,been B IH1 N,began B IH0 G AE1 N,begin B IH0 G IH1 N,believe B IH0 L IY1 V,below B IH0 L OW1,beside B IH0 S AY1 D,better B EH1 T ER0,beyond B IH0 AA1 N D,bi B AY1,bio B AY2 OW1,bis B IH1 S,blacksmith B L AE1 K S M IH2 TH,blood B L AH1 D,board B AO1 R D,bomb B AA1 M,bonus B OW1 N AH0 S,boolean B UW0 L IY1 AH0 N,bow B AW1,bowling B OW1 L IH0 NG,boxing B AA1 K S IH0 NG,break B R EY1 K,breaking B R EY1 K IH0 NG,breath B R EH1 TH,bridge B R IH1 JH,brief B R IY1 F,brilliant B R IH1 L Y AH0 N T,bronze B R AA1 N Z,brown B R AW1 N,browser B R AW1 Z ER0,browsers B R AW1 Z ER0 Z,budget B AH1 JH IH0 T,builtin B IH1 L T IH2 N,bullet B UH1 L AH0 T,bullets B UH1 L AH0 T S,buttons B AH1 T AH0 N Z,ca K AH1,cache K AE1 SH,cada K AA1 D AH0,cameras K AE1 M ER0 AH0 Z,campaign K AE0 M P EY1 N,cannons K AE1 N AH0 N Z,canvas K AE1 N V AH0 S,canyon K AE1 N Y AH0 N,capable K EY1 P AH0 B AH0 L,captain K AE1 P T AH0 N,captain's K AE1 P T AH0 N Z,careful K EH1 R F AH0 L,carrot K AE1 R AH0 T,casa K AA1 S AH0,castle K AE1 S AH0 L,catalogue K AE1 T AH0 L AO2 G,cavern K AE1 V ER0 N,cc S IY2 S IY1,ce S IY2 IY1,certain S ER1 T AH0 N,cha CH AA1,champion CH AE1 M P IY0 AH0 N,character K EH1 R IH0 K T ER0,characters K AE1 R AH0 K T ER0 Z,chase CH EY1 S,che CH EY1,checkered CH EH1 K ER0 D,checkpoint CH EH1 K P OY2 N T,children CH IH1 L D R AH0 N,chromium K R OW1 M IY0 AH0 M,cie S IY1,circuit S ER1 K AH0 T,city S IH1 T IY0,client K L AY1 AH0 N T,climb K L AY1 M,climbing K L AY1 M IH0 NG,close K L OW1 S,closed K L OW1 Z D,collect K AH0 L EH1 K T,collected K AH0 L EH1 K T AH0 D,collects K AH0 L EH1 K T S,collider K AH0 L AY1 D ER0,collision K AH0 L IH1 ZH AH0 N,colonel K ER1 N AH0 L,color K AH1 L ER0,colors K AH1 L ER0 Z,colosseum K AA2 L AH0 S IY1 AH0 M,combat K AA1 M B AE0 T,comet K AA1 M AH0 T,comfort K AH1 M F ER0 T,coming K AH1 M IH0 NG,command K AH0 M AE1 N D,commander K AH0 M AE1 N D ER0,common K AA1 M AH0 N,compare K AH0 M P EH1 R,compass K AH1 M P AH0 S,compile K AH0 M P AY1 L,complete K AH0 M P L IY1 T,completed K AH0 M P L IY1 T AH0 D,component K AH0 M P OW1 N AH0 N T,components K AH0 M P OW1 N AH0 N T S,compressed K AH0 M P R EH1 S T,compression K AH0 M P R EH1 SH AH0 N,computation K AA2 M P Y AH0 T EY1 SH AH0 N,compute K AH0 M P Y UW1 T,computed K AH0 M P Y UW1 T AH0 D,computer K AH0 M P Y UW1 T ER0,concrete K AH0 N K R IY1 T,configuration K AH0 N F IH2 G Y ER0 EY1 SH AH0 N,confirm K AH0 N F ER1 M,confirmed K AH0 N F ER1 M D,confusing K AH0 N F Y UW1 Z IH0 NG,congratulations K AH0 N G R AE2 CH AH0 L EY1 SH AH0 N Z,connect K AH0 N EH1 K T,connected K AH0 N EH1 K T IH0 D,connection K AH0 N EH1 K SH AH0 N,consistent K AH0 N S IH1 S T AH0 N T,console K AA1 N S OW0 L,constant K AA1 N S T AH0 N T,contact K AA1 N T AE2 K T,contain K AH0 N T EY1 N,contains K AH0 N T EY1 N Z,content K AA1 N T EH0 N T,context K AA1 N T EH0 K S T,continue K AH0 N T IH1 N Y UW0,control K AH0 N T R OW1 L,controller K AH0 N T R OW1 L ER0,controls K AH0 N T R OW1 L Z,conversion K AH0 N V ER1 ZH AH0 N,convex K AH0 N V EH1 K S,cooperative K OW0 AA1 P ER0 EY2 T IH0 V,coordinate K OW0 AO1 R D AH0 N AH0 T,correct K ER0 EH1 K T,cost K AA1 S T,couldn't K UH1 D AH0 N T,countdown K AW1 N T D AW2 N,country K AH1 N T R IY0,cow K AW1,cowboy K AW1 B OY2,create K R IY0 EY1 T,created K R IY0 EY1 T AH0 D,creating K R IY0 EY1 T IH0 NG,crown K R AW1 N,da D AA1,dama D AA1 M AH0,das D AE1 S,data D EY1 T AH0,death D EH1 TH,decide D IH2 S AY1 D,define D IH0 F AY1 N,defined D IH0 F AY1 N D,demo D EH1 M OW0,demon D IY1 M AH0 N,demons D IY1 M AH0 N Z,deprecated D EH1 P R AH0 K EY2 T AH0 D,des D EH1 S,desert D EH1 Z ER0 T,destination D EH2 S T AH0 N EY1 SH AH0 N,destiny D EH1 S T AH0 N IY0,detonate D EH1 T AH0 N EY2 T,deux D UW1,develop D IH0 V EH1 L AH0 P,developer D IH0 V EH1 L AH0 P ER0,device D IH0 V AY1 S,devil D EH1 V AH0 L,di D IY1,dia D IY1 AH0,dialogue D AY1 AH0 L AO2 G,diamond D AY1 M AH0 N D,didn't D IH1 D AH0 N T,died D AY1 D,different D IH1 F ER0 AH0 N T,direct D ER0 EH1 K T,direction D ER0 EH1 K SH AH0 N,disabled D IH0 S EY1 B AH0 L D,disarmed D IH0 S AA1 R M D,disconnected D IH2 S K AH0 N EH1 K T IH0 D,displacement D IH0 S P L EY1 S M AH0 N T,distance D IH1 S T AH0 N S,distances D IH1 S T AH0 N S AH0 Z,distant D IH1 S T AH0 N T,document D AA1 K Y AH0 M EH0 N T,dodge D AA1 JH,doesn't D AH1 Z AH0 N T,dollars D AA1 L ER0 Z,don D AA1 N,don't D OW1 N T,done D AH1 N,dos D AO1 S,dr D R AY1 V,driven D R IH1 V AH0 N,dual D UW1 AH0 L,dungeon D AH1 N JH AH0 N,duration D UH1 R EY1 SH AH0 N,edge EH1 JH,edges EH1 JH AH0 Z,edi IY1 D IY0,effect IH0 F EH1 K T,effects IH0 F EH1 K T S,efficient IH0 F IH1 SH AH0 N T,effort EH1 F ER0 T,eighteen EY0 T IY1 N,eighth EY1 T TH,ein AY1 N,electric IH0 L EH1 K T R IH0 K,element EH1 L AH0 M AH0 N T,eleven IH0 L EH1 V AH0 N,eliminated IH0 L IH1 M AH0 N EY2 T IH0 D,elimination IH0 L IH2 M AH0 N EY1 SH AH0 N,elixir IH0 L IH1 K S ER0,emerald EH1 M R AH0 L D,emo IY1 M OW2,empire EH1 M P AY0 ER0,enable EH0 N EY1 B AH0 L,enabled EH0 N EY1 B AH0 L D,ending EH1 N D IH0 NG,enemies EH1 N AH0 M IY0 Z,enemy EH1 N AH0 M IY0,energy EH1 N ER0 JH IY0,engine EH1 N JH AH0 N,english IH1 NG G L IH0 SH,entre AA1 N T R EY0,episode EH1 P AH0 S OW2 D,equal IY1 K W AH0 L,equals IY1 K W AH0 L Z,equate IH0 K W EY1 T,equipment IH0 K W IH1 P M AH0 N T,error EH1 R ER0,errors EH1 R ER0 Z,es EH1 S,escape IH0 S K EY1 P,escaped IH0 S K EY1 P T,escort EH0 S K AO1 R T,este EH1 S T EY0,etc EH2 T S EH1 T ER0 AH0,evening IY1 V N IH0 NG,event IH0 V EH1 N T,events IH0 V EH1 N T S,everyone EH1 V R IY0 W AH2 N,everything EH1 V R IY0 TH IH2 NG,everywhere EH1 V R IY0 W EH2 R,evil IY1 V AH0 L,exact IH0 G Z AE1 K T,example IH0 G Z AE1 M P AH0 L,examples IH0 G Z AE1 M P AH0 L Z,excellent EH1 K S AH0 L AH0 N T,excuse IH0 K S K Y UW1 S,exist IH0 G Z IH1 S T,exists IH0 G Z IH1 S T S,exit EH1 G Z IH0 T,extras EH1 K S T R AH0 Z,failure F EY1 L Y ER0,fata F AA1 T AH0,father F AA1 DH ER0,fe F EY1,feed F IY1 D,ferry F EH1 R IY0,fi F AY1,field F IY1 L D,fields F IY1 L D Z,fifteen F IH0 F T IY1 N,figure F IH1 G Y ER0,filename F AY1 L N EY2 M,final F AY1 N AH0 L,fini F IY1 N IY0,finish F IH1 N IH0 SH,fire F AY1 ER0,fires F AY1 ER0 Z,fixed F IH1 K S T,flower F L AW1 ER0,flowers F L AW1 ER0 Z,focus F OW1 K AH0 S,font F AA1 N T,food F UW1 D,foot F UH1 T,football F UH1 T B AO2 L,for F AO0 R,forest F AO1 R AH0 S T,forget F ER0 G EH1 T,format F AO1 R M AE2 T,formats F AO1 R M AE2 T S,forward F AO1 R W ER0 D,fourteen F AO1 R T IY1 N,friend F R EH1 N D,friends F R EH1 N D Z,from F R AH1 M,fu F UW1,function F AH1 NG K SH AH0 N,functional F AH1 NG K SH AH0 N AH0 L,ga G AA1,gaba G AA1 B AH0,galaxy G AE1 L AH0 K S IY0,gameplay G EY1 M P L EY2,gara G AE1 R AH0,garage G ER0 AA1 ZH,gauche G OW1 SH,gauntlet G AO1 N T L AH0 T,gear G IH1 R,general JH EH1 N ER0 AH0 L,generated JH EH1 N ER0 EY2 T AH0 D,generator JH EH1 N ER0 EY2 T ER0,genre ZH AA1 N R AH0,geometries JH IY0 AA1 M AH0 T R IY0 Z,geometry JH IY0 AA1 M AH0 T R IY0,geri JH EH1 R IY2,ghost G OW1 S T,gibberish G IH1 B ER0 IH0 SH,gladiator G L AE1 D IY0 EY2 T ER0,global G L OW1 B AH0 L,godlike G AA1 D L AY2 K,gone G AO1 N,gonna G AA1 N AH0,goodbye G UH2 D B AY1,grandmaster G R AE1 N D M AE2 S T ER0,grenade G R AH0 N EY1 D,gu G UW1,guardian G AA1 R D IY0 AH0 N,guardians G AA1 R D IY0 AH0 N Z,guitar G IH0 T AA1 R,ha HH AA1,hadn't HH AE1 D AH0 N T,half HH AE1 F,harbour HH AA1 R B ER0,hardware HH AA1 R D W EH2 R,has HH AE1 Z,hasn't HH AE1 Z AH0 N T,he'd HH IY1 D,he'll HH IY1 L,headless HH EH1 D L AH0 S,headshot HH EH1 D SH AA2 T,health HH EH1 L TH,hear HH IY1 R,heard HH ER1 D,heart HH AA1 R T,hearts HH AA1 R T S,heaven HH EH1 V AH0 N,heavy HH EH1 V IY0,height HH AY1 T,hello HH AH0 L OW1,helpful HH EH1 L P F AH0 L,hemisphere HH EH1 M IH0 S F IH2 R,here HH IY1 R,hero HH IH1 R OW0,heroes HH IH1 R OW0 Z,heroine HH EH1 R OW0 AH0 N,hi HH AY1,highscore HH AY2 S K AO1 R,hindi HH IH1 N D IY0,his HH IH1 Z,holy HH OW1 L IY0,honey HH AH1 N IY0,horizontal HH AO2 R AH0 Z AA1 N T AH0 L,house HH AW1 S,however HH AW2 EH1 V ER0,hp EY1 CH P IY1,html EY2 CH T IY2 EH2 M EH1 L,hu HH UW1,human HH Y UW1 M AH0 N,hundred HH AH1 N D R AH0 D,hz HH ER1 T Z,i'd AY1 D,i'll AY1 L,i'm AY1 M,ia IY1 AH0,icon AY1 K AA0 N,idea AY0 D IY1 AH0,identity AY0 D EH1 N T IH0 T IY2,idle AY1 D AH0 L,ignored IH2 G N AO1 R D,implementation IH2 M P L AH0 M EH0 N T EY1 SH AH0 N,implemented IH1 M P L AH0 M EH2 N T AH0 D,import IH2 M P AO1 R T,important IH2 M P AO1 R T AH0 N T,impossible IH2 M P AA1 S AH0 B AH0 L,in IH0 N,ina IY1 N AH0,include IH2 N K L UW1 D,includes IH2 N K L UW1 D Z,including IH2 N K L UW1 D IH0 NG,incoming IH1 N K AH2 M IH0 NG,incomplete IH2 N K AH0 M P L IY1 T,incredible IH2 N K R EH1 D AH0 B AH0 L,independent IH2 N D IH0 P EH1 N D AH0 N T,indexed IH1 N D EH0 K S T,indirect IH2 N D ER0 EH1 K T,infiltrate IH1 N F IH0 L T R EY2 T,influence IH1 N F L UW0 AH0 N S,influences IH1 N F L UW2 AH0 N S IH0 Z,information IH2 N F ER0 M EY1 SH AH0 N,initialized IH2 N IH1 SH AH0 L AY2 Z D,ink IH1 NG K,inputs IH1 N P UH2 T S,inside IH2 N S AY1 D,inspect IH2 N S P EH1 K T,inspired IH2 N S P AY1 ER0 D,install IH2 N S T AO1 L,installed IH2 N S T AO1 L D,instance IH1 N S T AH0 N S,instances IH1 N S T AH0 N S AH0 Z,instantiate IH2 N S T AE1 N SH IY0 EY2 T,instead IH2 N S T EH1 D,instructions IH2 N S T R AH1 K SH AH0 N Z,integer IH1 N T AH0 JH ER0,interact IH2 N T ER0 AE1 K T,interest IH1 N T R AH0 S T,interface IH1 N T ER0 F EY2 S,interleave IH2 N T ER0 L IY1 V,interleaved IH2 N T ER0 L IY1 V D,internal IH2 N T ER1 N AH0 L,interpolation IH2 T ER1 P AH0 L EY2 SH AH0 N,interview IH1 N T ER0 V Y UW2,intruder IH2 N T R UW1 D ER0,intruders IH2 N T R UW1 D ER0 Z,invalid IH1 N V AH0 L AH0 D,inventory IH2 N V AH0 N T AO1 R IY0,inverse IH2 N V ER1 S,invert IH2 N V ER1 T,inverted IH2 N V ER1 T IH0 D,invocation IH2 N V AH0 K EY1 SH AH0 N,iron AY1 ER0 N,isa IY1 S AH0,island AY1 L AH0 N D,isn't IH1 Z AH0 N T,ito IY1 T OW0,itself IH2 T S EH1 L F,ja Y AA1,java JH AA1 V AH0,ji JH IY1,journey JH ER1 N IY0,ka K AA1,kai K AY1,kanan K EY1 N AH0 N,kasi K AA1 Z IY0,ke K EH1,keyboard K IY1 B AO2 R D,ki K IY1,kiri K IH1 R IY0,ku K UW1,kwan K W AA1 N,kwanza K W AA1 N Z AH0,la L AA1,lama L AA1 M AH0,lango L AA1 NG G OW0,las L AA1 S,laser L EY1 Z ER0,lat L AA1 T,later L EY1 T ER0,latitudinal L AE2 T AH0 T UW1 D AH0 N AH0 L,laugh L AE1 F,lava L AA1 V AH0,le L AH0,lead L EH1 D,leader L IY1 D ER0,leaderboard L IY1 D ER0 B AO2 R D,ledger L EH1 JH ER0,legend L EH1 JH AH0 N D,legendary L EH1 JH AH0 N D EH2 R IY0,length L EH1 NG K TH,les L EH1 S,less L EH1 S,level L EH1 V AH0 L,li L IY1,library L AY1 B R EH0 R IY2,license L AY1 S AH0 N S,lieutenant L UW0 T EH1 N AH0 N T,likely L AY1 K L IY0,limit L IH1 M AH0 T,linear L IH1 N IY0 ER0,listen L IH1 S AH0 N,listener L IH1 S AH0 N ER0,lives L IH1 V Z,living L IH1 V IH0 NG,logarithmic L AA2 G ER0 IH1 DH M IH0 K,longitudinal L AA2 N JH AH0 T UW1 D AH0 N AH0 L,los L OW1 S,lose L UW1 Z,loser L UW1 Z ER0,loss L AO1 S,lost L AO1 S T,ma M AA1,machine M AH0 SH IY1 N,magazine M AE1 G AH0 Z IY2 N,mai M AY1,mais M EY1 S,major M EY1 JH ER0,malo M AA1 L OW0,mana M AA1 N AH0,management M AE1 N AH0 JH M AH0 N T,manette M AH0 N EH1 T,mara M AA1 R AH0,marathon M EH1 R AH0 TH AA2 N,material M AH0 T IH1 R IY0 AH0 L,materials M AH0 T IH1 R IY0 AH0 L Z,matrices M EY1 T R IH0 S IH0 Z,matrix M EY1 T R IH0 K S,maybe M EY1 B IY0,mba EH1 M B IY1 EY1,md EH2 M D IY1,medium M IY1 D IY0 AH0 M,memory M EH1 M ER0 IY0,menus M EH1 N Y UW0 Z,merchant M ER1 CH AH0 N T,mesa M EY1 S AH0,method M EH1 TH AH0 D,mi M IY1,mia M IY1 AH0,microphone M AY1 K R AH0 F OW2 N,million M IH1 L Y AH0 N,minus M AY1 N AH0 S,minute M IH1 N AH0 T,minutes M IH1 N AH0 T S,mira M IH1 R AH0,mirror M IH1 R ER0,mit EH1 M AY1 T IY1,mobile M OW1 B AH0 L,modal M OW1 D AH0 L,model M AA1 D AH0 L,module M AA1 JH UW0 L,money M AH1 N IY0,monster M AA1 N S T ER0,monsters M AA1 N S T ER0 Z,motor M OW1 T ER0,mountain M AW1 N T AH0 N,mouse M AW1 S,movement M UW1 V M AH0 N T,ms M IH1 Z,mu M UW1,multi M AH1 L T IY0,multiplayer M AH1 L T IY0 P L EY2 ER0,multiplier M AH1 L T AH0 P L AY2 ER0,multiply M AH1 L T AH0 P L AY2,muri M UH1 R IY0,na N AA1,native N EY1 T IH0 V,navigation N AE1 V AH0 G EY1 SH AH0 N,nearby N IH1 R B AY1,ng EH1 NG,ngo EH0 NG G OW1,ni N IY1,nie N IY1,nightmare N AY1 T M EH2 R,nineteen N AY1 N T IY1 N,ninety N AY1 N T IY0,nintendo N IH0 N T EH1 N D OW0,ninth N AY1 N TH,nobody N OW1 B AA2 D IY2,non N AA1 N,none N AH1 N,normalize N AO1 R M AH0 L AY2 Z,normalized N AO1 R M AH0 L AY2 Z D,northeast N AO2 R TH IY1 S T,northwest N AO2 R TH W EH1 S T,nothing N AH1 TH IH0 NG,notice N OW1 T AH0 S,nova N OW1 V AH0,novo N OW1 V OW0,nowhere N OW1 W EH2 R,objective AH0 B JH EH1 K T IH0 V,ocean OW1 SH AH0 N,och AA1 K,of AH0 V,official AH0 F IH1 SH AH0 L,offline AO1 F L AY2 N,offset AO0 F S EH1 T,often AO1 F AH0 N,oh OW1,ok OW1 K EY1,okay OW2 K EY1,online AO1 N L AY2 N,opacity OW0 P AE1 S AH0 T IY0,opened OW1 P AH0 N D,opening OW1 P AH0 N IH0 NG,operation AA2 P ER0 EY1 SH AH0 N,opus OW1 P AH0 S,orange AO1 R AH0 N JH,original ER0 IH1 JH AH0 N AH0 L,os AA1 S,ou UW1,our AW1 ER0,outline AW1 T L AY2 N,outside AW1 T S AY1 D,overtime OW1 V ER0 T AY2 M,owl AW1 L,pa P AA1,panel P AE1 N AH0 L,parallax P EH1 R AH0 L AE2 K S,parallel P EH1 R AH0 L EH2 L,parameter P ER0 AE1 M AH0 T ER0,parameters P ER0 AE1 M AH0 T ER0 Z,pas P AA1 Z,pass P AE1 S,passe P AE2 S EY1,passed P AE1 S T,paths P AE1 DH Z,patrol P AH0 T R OW1 L,penalty P EH1 N AH0 L T IY0,performance P ER0 F AO1 R M AH0 N S,person P ER1 S AH0 N,photo F OW1 T OW2,physics F IH1 Z IH0 K S,pi P AY1,piano P IY0 AE1 N OW0,piece P IY1 S,pier P IH1 R,pilot P AY1 L AH0 T,pipeline P AY1 P L AY2 N,pirate P AY1 R AH0 T,pirates P AY1 R AH0 T S,pistol P IH1 S T AH0 L,pixel P IH1 K S AH0 L,pixels P IH1 K S AH0 L Z,pizza P IY1 T S AH0,planet P L AE1 N AH0 T,planets P L AE1 N AH0 T S,platoon P L AH0 T UW1 N,playful P L EY1 F AH0 L,podium P OW1 D IY0 AH0 M,poisoned P OY1 Z AH0 N D,police P AH0 L IY1 S,pon P AA1 N,pont P AA1 N T,ponte P AA1 N T,ponto P AA1 N T OW2,pos P AA1 S,poses P OW1 Z AH0 Z,position P AH0 Z IH1 SH AH0 N,potato P AH0 T EY1 T OW2,pou P UW1,pr P IY1 AA1 R,prefers P R AH0 F ER1 Z,prepare P R IY0 P EH1 R,presenting P R IH0 Z EH1 N T IH0 NG,preset P R IY0 S EH1 T,pressure P R EH1 SH ER0,previous P R IY1 V IY0 AH0 S,pri P R AY1,primary P R AY1 M EH2 R IY0,prisoner P R IH1 Z AH0 N ER0,private P R AY1 V AH0 T,problem P R AA1 B L AH0 M,procedural P R AH0 S IY1 JH ER0 AH0 L,process P R AA1 S EH2 S,produce P R AH0 D UW1 S,product P R AA1 D AH0 K T,profile P R OW1 F AY2 L,program P R OW1 G R AE2 M,progress P R AA1 G R EH2 S,projection P R AH0 JH EH1 K SH AH0 N,promise P R AA1 M AH0 S,property P R AA1 P ER0 T IY0,prophecy P R AA1 F AH0 S IY0,protect P R AH0 T EH1 K T,protector P R AH0 T EH1 K T ER0,protocol P R OW1 T AH0 K AA2 L,pu P UW1,pull P UH1 L,punto P UW1 N T OW2,push P UH1 SH,python P AY1 TH AA0 N,qu K UW1,quadratic K W AA0 D R AA1 T IH0 K,quadruple K W AA0 D R UW1 P AH0 L,qualified K W AA1 L AH0 F AY2 D,qualifying K W AA1 L AH0 F AY2 IH0 NG,quality K W AA1 L AH0 T IY0,que K Y UW1,query K W IY1 R IY0,qui K IY1,ra R AA1,radar R EY1 D AA2 R,radio R EY1 D IY0 OW2,radius R EY1 D IY0 AH0 S,rampage R AE1 M P EY2 JH,re R EY1,reactor R IY0 AE1 K T ER0,readable R IY1 D AH0 B AH0 L,reason R IY1 Z AH0 N,reasoning R IY1 Z AH0 N IH0 NG,received R AH0 S IY1 V D,reconnect R IY0 K AH0 N EH1 K T,record R AH0 K AO1 R D,recorded R AH0 K AO1 R D IH0 D,recorder R IH0 K AO1 R D ER0,records R AH0 K AO1 R D Z,recover R IH0 K AH1 V ER0,recovery R IH0 K AH1 V R IY0,reduce R AH0 D UW1 S,reduced R AH0 D UW1 S T,reed R IY1 D,referee R EH2 F ER0 IY1,reference R EH1 F ER0 AH0 N S,reflector R IH0 F L EH1 K T ER0,reinforcements R IY2 IH0 N F AO1 R S M AH0 N T S,relative R EH1 L AH0 T IH0 V,release R IY0 L IY1 S,remain R IH0 M EY1 N,remaining R IH0 M EY1 N IH0 NG,remember R IH0 M EH1 M B ER0,render R EH1 N D ER0,rendering R EH1 N D ER0 IH0 NG,repair R IH0 P EH1 R,repeat R IH0 P IY1 T,replace R IY2 P L EY1 S,replay R IY0 P L EY1,reply R IH0 P L AY1,request R IH0 K W EH1 S T,requested R IH0 K W EH1 S T IH0 D,require R IY2 K W AY1 ER0,required R IY0 K W AY1 ER0 D,requires R IY0 K W AY1 ER0 Z,res R EY1 Z,rescue R EH1 S K Y UW0,rescued R EH1 S K Y UW0 D,research R IY0 S ER1 CH,reserved R IH0 Z ER1 V D,reset R IY0 S EH1 T,resolution R EH2 Z AH0 L UW1 SH AH0 N,resources R IY1 S AO0 R S IH0 Z,respawn R IY0 S P AO1 N,respawned R IY0 S P AO1 N D,respawning R IY0 S P AO1 N IX0 NG,restart R IY0 S T AA1 R T,result R IH0 Z AH1 L T,results R IH0 Z AH1 L T S,resume R IH0 Z UW1 M,retreat R IY0 T R IY1 T,retry R IY0 T R AY1,return R IH0 T ER1 N,returned R IH0 T ER1 N D,returns R IH0 T ER1 N Z,reverse R IH0 V ER1 S,reversed R IH0 V ER1 S T,revive R IH0 V AY1 V,reward R IH0 W AO1 R D,rhythm R IH1 DH AH0 M,rifle R AY1 F AH0 L,rigid R IH1 JH AH0 D,rio R IY1 OW0,rival R AY1 V AH0 L,river R IH1 V ER0,roa R OW1 AH0,robot R OW1 B AA2 T,rogue R OW1 G,roll R OW1 L,rota R OW1 T AH0,rotation R OW0 T EY1 SH AH0 N,route R UW1 T,routes R UW1 T S,sa S AA1,sabotage S AE1 B AH0 T AA2 ZH,sacred S EY1 K R AH0 D,safari S AH0 F AA1 R IY0,saloon S AH0 L UW1 N,sama S AA1 M AH0,sapphire S AE1 F AY0 ER0,saxophone S AE1 K S AH0 F OW2 N,says S EH1 Z,scoreboard S K AO1 R B AO2 R D,scroll S K R OW1 L,se S EY1,search S ER1 CH,second S EH1 K AH0 N D,seconds S EH1 K AH0 N D Z,secret S IY1 K R AH0 T,secrets S IY1 K R AH0 T S,seed S IY1 D,segundo S EH2 G UH1 N D OW2,select S AH0 L EH1 K T,selected S AH0 L EH1 K T IH0 D,separate S EH1 P ER0 EY2 T,sergeant S AA1 R JH AH0 N T,seven S EH1 V AH0 N,seventeen S EH1 V AH0 N T IY1 N,seventh S EH1 V AH0 N TH,seventy S EH1 V AH0 N T IY0,several S EH1 V R AH0 L,shall SH AE1 L,she'd SH IY1 D,she'll SH IY1 L,shi SH IY1,shield SH IY1 L D,shields SH IY1 L D Z,shouldn't SH UH1 D AH0 N T,si S IY1,sie S IY1,silently S AY1 L AH0 N T L IY0,simulation S IH2 M Y AH0 L EY1 SH AH0 N,sind S IH1 N D,singleplayer S IH1 NG G AX0 L P L EY2 ER0,sixteen S IH0 K S T IY1 N,skateboard S K EY1 T B AO2 R D,skeleton S K EH1 L AH0 T AH0 N,skiing S K IY1 IH0 NG,soccer S AA1 K ER0,software S AO1 F T W EH2 R,soldier S OW1 L JH ER0,solo S OW1 L OW2,someone S AH1 M W AH2 N,sometimes S AH0 M T AY1 M Z,somewhere S AH1 M W EH2 R,sonnet S AA1 N IH0 T,soprano S AH0 P R AA1 N OW0,sorcerer S AO1 R S ER0 ER0,soul S OW1 L,sous S UW1 Z,southeast S AW2 TH IY1 S T,southwest S AW2 TH W EH1 S T,spaceship S P EY1 S SH IH2 P,spiel S P IY1 L,spirit S P IH1 R AH0 T,squad S K W AA1 D,squadron S K W AA1 D R AH0 N,square S K W EH1 R,st S T R IY1 T,sta S T AH1,stadium S T EY1 D IY0 AH0 M,standalone S T AE1 N D AH0 L OW2 N,standard S T AE1 N D ER0 D,stealth S T EH1 L TH,study S T AH1 D IY0,submarine S AH1 B M ER0 IY2 N,success S AH0 K S EH1 S,sunset S AH1 N S EH2 T,supplied S AH0 P L AY1 D,supplies S AH0 P L AY1 Z,supply S AH0 P L AY1,support S AH0 P AO1 R T,supported S AH0 P AO1 R T IH0 D,supports S AH0 P AO1 R T S,sure SH UH1 R,surface S ER1 F AH0 S,survive S ER0 V AY1 V,survived S ER0 V AY1 V D,survivor S ER0 V AY1 V ER0,survivors S ER0 V AY1 V ER0 Z,suspect S AH0 S P EH1 K T,sword S AO1 R D,synthesized S IH1 N TH IH0 S AY2 Z D,ta T AA1,tagline T AE1 G L AY2 N,tai T AY1,tangent T AE1 N JH AH0 N T,tangents T AE1 N JH AH0 N T S,technique T EH0 K N IY1 K,teleport T EH1 L AX0 P AO2 R T,terrain T ER0 EY1 N,terrible T EH1 R AH0 B AH0 L,th T IY1 EY1 CH,that's DH AE1 T S,the DH AX0,they're DH EH1 R,thief TH IY1 F,thing TH IH1 NG,thirteen TH ER1 T IY1 N,thirty TH ER1 D IY2,thousand TH AW1 Z AH0 N D,thumb TH AH1 M,ti T IY1,tier T IY1 R,tire T AY1 ER0,tires T AY1 ER0 Z,title T AY1 T AH0 L,titles T AY1 T AH0 L Z,to T UW0,today T AH0 D EY1,todos T UW2 D UW1 Z,together T AH0 G EH1 DH ER0,tomato T AH0 M EY1 T OW2,tomb T UW1 M,tomorrow T AH0 M AA1 R OW2,total T OW1 T AH0 L,touch T AH1 CH,touche T UW1 SH,tour T UH1 R,tournament T UH1 R N AH0 M AH0 N T,toward T AH0 W AO1 R D,towards T AH0 W AO1 R D Z,tower T AW1 ER0,town T AW1 N,transform T R AE0 N S F AO1 R M,transformed T R AE0 N S F AO1 R M D,transition T R AE0 N Z IH1 SH AH0 N,translation T R AE0 N Z L EY1 SH AH0 N,travel T R AE1 V AH0 L,tre T R EY1,trees T R IY1 Z,triangle T R AY1 AE2 NG G AH0 L,trois T W AA1,trophy T R OW1 F IY0,truth T R UW1 TH,ts T IY1 EH1 S,tutorial T UW0 T AO1 R IY0 AH0 L,tv T IY1 V IY1,ui Y UW1 AY1,una UW1 N AH0,unable AH0 N EY1 B AH0 L,unavailable AH2 N AH0 V EY1 L AH0 B AH0 L,undefined AH2 N D IH0 F AY1 N D,understand AH2 N D ER0 S T AE1 N D,undetected AH2 N D IH0 T EH1 K T IH0 D,uniform Y UW1 N AH0 F AO2 R M,uniforms Y UW1 N AH0 F AO2 R M Z,universe Y UW1 N AH0 V ER2 S,unknown AH0 N N OW1 N,unsupported AH0 N S AH0 P AO1 R T IH0 D,until AH0 N T IH1 L,update AH0 P D EY1 T,upgrade AH0 P G R EY1 D,upgraded AH0 P G R EY1 D IH0 D,uri Y ER1 IY0,usa Y UW2 EH2 S EY1,usage Y UW1 S AH0 JH,use Y UW1 S,used Y UW1 Z D,useful Y UW1 S F AH0 L,uses Y UW1 S AH0 Z,using Y UW1 Z IH0 NG,usual Y UW1 ZH AH0 W AH0 L,uv Y UW1 V IY1,value V AE1 L Y UW0,values V AE1 L Y UW0 Z,vehicle V IY1 HH IH0 K AH0 L,velocity V AH0 L AA1 S AH0 T IY0,vers V ER1 S,version V ER1 ZH AH0 N,vertex V ER1 T EH2 K S,vi V AY1,via V AY1 AH0,victory V IH1 K T ER0 IY0,villain V IH1 L AH0 N,vis V IH1 S,visit V IH1 Z IH0 T,visual V IH1 ZH AH0 W AH0 L,volcano V AA0 L K EY1 N OW0,volume V AA1 L Y UW0 M,von V AO1 N,vous V UW1,vowel V AW1 AH0 L,wa W AA1,wand W AA1 N D,wanna W AA1 N AH0,want W AA1 N T,wanted W AO1 N T IH0 D,warrior W AO1 R IY0 ER0,wasn't W AA1 Z AH0 N T,we'd W IY1 D,we'll W IY1 L,we're W IY1 R,weapon W EH1 P AH0 N,weapons W EH1 P AH0 N Z,weather W EH1 DH ER0,weren't W ER1 AH0 N T,werewolf W EH1 R W UH2 L F,what W AH1 T,what's W AH1 T S,window W IH1 N D OW0,with W IH1 DH,within W IH0 DH IH1 N,without W IH0 TH AW1 T,wizard W IH1 Z ER0 D,wolf W UH1 L F,wolves W UH1 L V Z,won't W OW1 N T,wonderful W AH1 N D ER0 F AH0 L,wouldn't W UH1 D AH0 N T,wrestling R EH1 S L IH0 NG,xbox EH1 K S B AA2 K S,ya Y AA1,ye Y IY1,yes Y EH1 S,yi Y IY1,yon Y AA1 N,you're Y UH1 R,your Y AO0 R,yours Y UH1 R Z,yourself Y ER0 S EH1 L F,zero Z IH1 R OW0`;
// words that carry no weight in a sentence
const SMALL = new Set('a an the and or but nor of to in on at by for from with as is am are was were be been being have has had do does did will would shall should can could may might must i me my you your he him his she her it its we us our they them their this that these those there than then if so into onto upon'.split(' '));
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORDINAL = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const SHORT = { mr: 'mister', mrs: 'missus', dr: 'doctor', vs: 'versus', etc: 'et cetera', ok: 'okay' };
const LETTERS = { A: 'EY1', B: 'B IY1', C: 'S IY1', D: 'D IY1', E: 'IY1', F: 'EH1 F', G: 'JH IY1', H: 'EY1 CH', I: 'AY1', J: 'JH EY1', K: 'K EY1', L: 'EH1 L', M: 'EH1 M', N: 'EH1 N', O: 'OW1', P: 'P IY1', Q: 'K Y UW1', R: 'AA1 R', S: 'EH1 S', T: 'T IY1', U: 'Y UW1', V: 'V IY1', W: 'D AH1 B AX0 L Y UW0', X: 'EH1 K S', Y: 'W AY1', Z: 'Z IY1' };
const VOWEL = /^(AA|AE|AH|AO|AW|AX|AY|EH|ER|EY|IH|IX|IY|OW|OY|UH|UW|YU)/;

let byLetter = null, said = null;
function ready() {
  if (byLetter) return;
  const read = (s) => [...s].map((c) => CLASS[c] ?? c).join('');
  byLetter = {};
  for (const line of RULES.split('\n')) {
    const [, before, key, after, out] = /^(.*?)\[(.+?)\](.*?)=(.*)$/.exec(line);
    (byLetter[key[0]] ??= []).push({ before: new RegExp(`${read(before)}$`), key, after: new RegExp(`^${read(after)}`), out: out ? out.split(' ') : [] });
  }
  said = new Map(SAID.split(',').map((x) => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1).split(' ')]));
}
/** A word by the rules alone: its sounds, the stressed vowel marked. */
function sounded(word) {
  const s = ` ${word.toUpperCase().replace(/[^A-Z]/g, '')} `, out = [];
  for (let i = 1; i < s.length - 1;) {
    const L = s.slice(0, i), R = s.slice(i), rule = byLetter[s[i]]?.find((r) => R.startsWith(r.key) && r.before.test(L) && r.after.test(R.slice(r.key.length)));
    if (rule) out.push(...rule.out);
    i += rule?.key.length ?? 1;
  }
  // two of a consonant are one, "tch" is ch, and an r after an er is already said
  const p = out.filter((x, i) => !(x === out[i + 1] && !VOWEL.test(x)) && !(x === 'T' && out[i + 1] === 'CH') && !(x === 'R' && out[i - 1] === 'ER'));
  p.forEach((x, i) => { if (x === 'IY' && p[i + 1] === 'R') p[i] = 'IH'; });
  // the stress: before -tion, -ic, -ity and the like, else the first syllable that is not a light prefix
  const v = p.flatMap((x, i) => (VOWEL.test(x) ? [i] : [])), w = word.toLowerCase();
  let at = 0;
  if (v.length > 2 && /(tion|sion|cian|ic|ity|ial|ious|ian)s?$/.test(w)) at = Math.max(0, v.length - (/ity$/.test(w) ? 3 : 2));
  else if (v.length > 1 && (/^(a[^aeiou]|be|de|re|un|con|com|ex|en|in|im|dis|pre|pro|per|for)/.test(w) && w.length > 5 || p[v[0]] === 'AX')) at = 1;
  return p.map((x, i) => (VOWEL.test(x) ? x + (i === v[at] ? 1 : 0) : x));
}
const end = (p) => p.at(-1).replace(/\d$/, '');
const HISS = ['S', 'Z', 'SH', 'ZH', 'CH', 'JH'], DUMB = ['P', 'T', 'K', 'F', 'TH', 'S', 'SH', 'CH'];
/** The sounds of a word: from the list, from the list with an ending taken off, or by the rules. */
export function soundsOf(word) {
  ready();
  const w = word.toLowerCase().replace(/’/g, "'"), known = said.get(w);
  if (known) return known;
  const stem = (re, ...tries) => {
    const m = re.exec(w);
    return m && tries.map((t) => said.get(m[1] + t)).find(Boolean);
  };
  let p;
  if ((p = stem(/^(.{2,}?)'?s$/, ''))) return [...p, ...(HISS.includes(end(p)) ? ['IX0', 'Z'] : [DUMB.includes(end(p)) ? 'S' : 'Z'])];
  if ((p = stem(/^(.{2,})es$/, '', 'e'))) return [...p, ...(HISS.includes(end(p)) ? ['IX0', 'Z'] : ['Z'])];
  if ((p = stem(/^(.{2,})ed$/, '', 'e') ?? stem(/^(.{2,}?)([^aeiou])\2ed$/, w.at(-3)))) return [...p, ...('TD'.includes(end(p)) ? ['IX0', 'D'] : [DUMB.includes(end(p)) ? 'T' : 'D'])];
  if ((p = stem(/^(.{2,})ing$/, '', 'e') ?? stem(/^(.{2,}?)([^aeiou])\2ing$/, w.at(-4)))) return [...p, 'IX0', 'NG'];
  if ((p = stem(/^(.{3,})er$/, '', 'e') ?? stem(/^(.{2,}?)([^aeiou])\2er$/, w.at(-3)))) return [...p, 'ER0'];
  if ((p = stem(/^(.{3,})ly$/, ''))) return [...(end(p) === 'L' ? p.slice(0, -1) : p), 'L', 'IY0'];
  return sounded(w.replace(/'s$/, 's'));
}
function number(n) {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10) - 2], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? number(n % 100) : [])];
  if (n < 1e6) return [...number(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? number(n % 1000) : [])];
  if (n < 1e9) return [...number(Math.floor(n / 1e6)), 'million', ...(n % 1e6 ? number(n % 1e6) : [])];
  return [...String(n)].map((d) => ONES[+d]);
}
const R_COLOUR = { AA: 'AAR', AE: 'EHR', EH: 'EHR', EY: 'EHR', IH: 'IHR', IY: 'IHR', AO: 'AOR', OW: 'AOR', UH: 'UHR', UW: 'UHR' };
/** ARPAbet to the synthesizer's sounds: [name, stress], a light "ah" by itself, and vowels coloured by an r after them. */
function phones(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let [, n, s] = /^([A-Z]+)(\d?)$/.exec(list[i]) ?? [null, null, null];
    if (!n) throw new Error(`speech: "${list[i]}" is not a sound (ARPAbet, such as F AY1 N AX0 L)`);
    s = s === '' ? (VOWEL.test(n) ? 0 : null) : +s;
    if (n === 'AH' && s === 0) n = 'AX';
    if (n === 'AX') s = 0;
    const next = list[i + 1];
    if (next === 'R' && R_COLOUR[n] && !/\d$/.test(list[i + 2] ?? '')) {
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

/**
 * A line of dialogue as words to say: [{ text, from, to (its letters in the line), phones, small (a word with no weight),
 * end ('', ',', '.', '?' or '!') }]. Numbers are said ("3rd", "x2", "50%"), letters are spelled out in "HP". `names`:
 * how words of your own are said, { Zhan: 'ZH AA1 N' }; braces around the sounds do the same in the line itself.
 */
export function wordsOf(line, names = {}) {
  ready();
  const own = new Map(Object.entries(names).map(([k, v]) => [k.toLowerCase(), v.trim().split(/\s+/)]));
  const out = [], put = (words, from, to, list) => {
    for (const w of words) out.push({ text: line.slice(from, to), word: w, from, to, phones: phones(list ?? soundsOf(w)), small: SMALL.has(w), end: '' });
  };
  const re = /\{([^}]*)\}|([A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿ]+)*)|(\d[\d,]*)(st|nd|rd|th|%)?(?![A-Za-z])|(\d+)|([.?!,;:…]+)/g;
  let m;
  while ((m = re.exec(line))) {
    const from = m.index, to = from + m[0].length, [, given, word, num, tail, num2, stop] = m;
    if (given != null) {
      if (given.trim()) put(['{}'], from, to, given.trim().split(/\s+/));
    } else if (word) {
      const plain = word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), w = plain.toLowerCase();
      if (own.has(word.toLowerCase())) put([w], from, to, own.get(word.toLowerCase()));
      else if (w === 'x' && /^\d/.test(line.slice(to))) put(['times'], from, to);
      else if (/^[A-Z]{2,4}$/.test(plain) && !/[AEIOUY]/.test(plain)) put(['{}'], from, to, [...plain].flatMap((c, i) => LETTERS[c].replace('1', i === plain.length - 1 ? '1' : '2').split(' ')));
      else put((SHORT[w] ?? w).split(' '), from, to);
    } else if (num || num2) {
      const words = number(Number((num ?? num2).replace(/,/g, '')));
      if (/^(st|nd|rd|th)$/.test(tail ?? '')) words.push(((w) => ORDINAL[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`))(words.pop()));
      if (tail === '%') words.push('percent');
      put(words, from, to);
    } else if (stop && out.length) out.at(-1).end = stop.includes('?') ? '?' : stop.includes('!') ? '!' : /[.…]/.test(stop) ? '.' : ',';
  }
  if (!out.length) return out;
  if (!out.at(-1).end || out.at(-1).end === ',') out.at(-1).end = '.';
  out.forEach((x, i) => { // "the" before a vowel is "thee"
    if (x.word === 'the' && VOWEL.test(out[i + 1]?.phones[0]?.[0] ?? '')) x.phones = [['DH', null], ['IY', 0]];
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
