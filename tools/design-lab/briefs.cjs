'use strict';

// Fictional bilingual campaigns. Every translation, format and later issue
// of each campaign stays on the same side of the evaluation boundary.
// Rows: category, mark, series, EN/BM title, EN/BM detail, base RM, task.
const styles = {
  swiss: {
    direction: 'Swiss grid. Use asymmetry, clear type levels, strict edges and one colour accent.',
    train: [
      ['event','bicycle','GEAR CLUB','City Ride','Kayuh Kota','KL · 7 am','KL · 7 pagi',16,'Commuters need the ride time before the fee.'],
      ['product','pencil-ruler','SUDUT','Scale Set','Set Skala','Steel · 3 pieces','Keluli · 3 batang',32,'Help students compare the set size with the price.'],
      ['event','shapes','BENTUK','Form Lab','Makmal Bentuk','Ipoh · Studio 2','Ipoh · Studio 2',42,'Designers should spot the workshop and room first.']
    ],
    test: [
      ['event','train','RELA','Rail Forum','Forum Rel','Klang · Hall A','Klang · Dewan A',19,'Help planners find the forum venue without losing the date.'],
      ['product','map-trifold','LORONG','Town Atlas','Atlas Bandar','George Town · 48 pages','George Town · 48 halaman',27,'Visitors need the atlas name before the page count.'],
      ['event','buildings','FACET','Open Offices','Pejabat Terbuka','PJ · 10 am','PJ · 10 pagi',24,'Office visitors need the opening time and entry fee.'],
      ['product','clock','DETIK','Wall Clock','Jam Dinding','Silent dial · 28 cm','Dail senyap · 28 cm',68,'Buyers must distinguish clock diameter from price.'],
      ['event','cube','UNIT TIGA','Model Fair','Pesta Model','JB · Block C','JB · Blok C',12,'Collectors need the fair name and building in one glance.']
    ]
  },
  editorial: {
    direction: 'Editorial cover. Pair expressive display type with quiet captions, measured gaps and a coherent palette.',
    train: [
      ['product','book-open','NASKHAH','River Essays','Esei Sungai','First edition · 96 pages','Edisi sulung · 96 halaman',38,'Readers need a clear title and edition.'],
      ['event','feather','JENDELA','Poetry Hour','Jam Puisi','Kuching · 4 pm','Kuching · 4 petang',14,'Readers should find the recital time easily.'],
      ['food','coffee-bean','EMBER','Estate Roast','Kopi Ladang','Sabah beans · 250 g','Biji kopi Sabah · 250 g',33,'Help coffee buyers see origin and weight together.']
    ],
    test: [
      ['event','camera','SUDUT CAHAYA','Street Lens','Lensa Jalanan','Melaka · 5 pm','Melaka · 5 petang',34,'Photographers need the exhibition date and city.'],
      ['product','newspaper','PAPAN','Sunday Paper','Akhbar Ahad','Arts issue · 32 pages','Edisi seni · 32 halaman',9,'Newsstand readers need to see the theme before price.'],
      ['product','paint-brush','STUDIO LILIT','Brush Trio','Tiga Berus','Watercolour · Fine tips','Cat air · Hujung halus',29,'Painters should recognise a set of fine brushes.'],
      ['event','film-strip','BINGKAI','Short Films','Filem Pendek','Penang · 8 pm','Pulau Pinang · 8 malam',21,'Cinema visitors need the screening time and booking action.'],
      ['food','bread','RAGI','Sour Loaf','Roti Masam','Rye and sesame · 500 g','Rai dan bijan · 500 g',18,'Make the loaf and flavour easy to read from a queue.']
    ]
  },
  gig: {
    direction: 'Gig poster. Bold rhythmic type, strong colour contrast and space around the time and ticket details.',
    train: [
      ['event','guitar','GLASS ROOM','Amp Night','Malam Gitar','Shah Alam · 9 pm','Shah Alam · 9 malam',45,'Fans should read the gig title before the venue.'],
      ['event','radio','WAVE 8','Radio Live','Radio Langsung','KL · 8 pm','KL · 8 malam',27,'Listeners need the live broadcast time.'],
      ['event','headphones','SUARA 12','Beat Session','Sesi Rentak','Ampang · 7 pm','Ampang · 7 malam',18,'Producers must see the session and fee clearly.']
    ],
    test: [
      ['event','vinyl-record','KELAB ALUR','Vinyl Swap','Tukar Piring','Subang · 3 pm','Subang · 3 petang',13,'Collectors need the swap location and start time.'],
      ['event','microphone','LOUD HALL','Open Mic','Pentas Terbuka','Seremban · 8 pm','Seremban · 8 malam',22,'Performers need to see the open stage and entry fee.'],
      ['event','music-notes','SOUND DOCK','Harbour Jam','Rentak Jeti','Kuantan · Jetty 4','Kuantan · Jeti 4',36,'Music fans must distinguish the pier number from the fee.'],
      ['event','lightning','VOLT HOUSE','Bass Circuit','Litar Bes','Bangsar · 9 pm','Bangsar · 9 malam',56,'Clubgoers need the date and door time together.'],
      ['event','speaker-high','GEMA','Dub Garden','Taman Dub','Taiping · 6 pm','Taiping · 6 petang',39,'Give festival visitors a clear name and ticket action.']
    ]
  },
  playful: {
    direction: 'Playful print. Use lively shapes, warm colours and a strong type jump. Keep small details uncrowded.',
    train: [
      ['food','ice-cream','SNOW DOT','Mango Pop','Ais Mangga','Fresh fruit · Two bars','Buah segar · Dua batang',8,'Families should spot the flavour and portion.'],
      ['product','rainbow','CERIA','Rainbow Kit','Set Pelangi','Six washable colours','Enam warna boleh basuh',23,'Parents need the colour count before the price.'],
      ['event','game-controller','ARCADE 5','Game Day','Hari Permainan','PJ · 2 pm','PJ · 2 petang',11,'Players should find the arcade start time quickly.']
    ],
    test: [
      ['food','cookie','CRUMB CAFE','Choc Cookies','Biskut Coklat','Box of eight','Sekotak lapan keping',16,'Shoppers need the cookie count beside the flavour.'],
      ['event','paw-print','KAWAN BULU','Pet Parade','Perarakan Haiwan','Putrajaya · 8 am','Putrajaya · 8 pagi',14,'Pet owners should notice the parade and venue first.'],
      ['food','orange-slice','ZEST BAR','Citrus Fizz','Soda Limau','Lime and orange · 350 ml','Limau dan oren · 350 ml',10,'Separate drink volume from price at a glance.'],
      ['event','planet','ORBIT KIDS','Space Camp','Kem Angkasa','Nilai · Ages 7–10','Nilai · Umur 7–10',48,'Parents must distinguish the age range from the fee.'],
      ['product','cat','MISAI','Cat Stickers','Pelekat Kucing','Waterproof · 12 designs','Kalis air · 12 corak',12,'Children should recognise cats and the sticker count.']
    ]
  },
  minimal: {
    direction: 'Minimal design. Use generous negative space, a calm palette and precise size contrast for the key message.',
    train: [
      ['product','leaf','PALE','Linen Mist','Semburan Linen','Green leaves · 90 ml','Daun hijau · 90 ml',28,'Shoppers need the scent and bottle size together.'],
      ['event','mountains','JEJAK','Hill Walk','Jalan Bukit','Janda Baik · 7 am','Janda Baik · 7 pagi',24,'Walkers must find the early meeting time.'],
      ['food','tea-bag','MORNING LANE','White Tea','Teh Putih','Loose leaves · 50 g','Daun teh · 50 g',32,'Tea drinkers need the variety before the weight.']
    ],
    test: [
      ['product','plant','SEMAI','Desk Plant','Pokok Meja','Clay pot included','Termasuk pasu tanah liat',27,'Buyers should see that the pot is included.'],
      ['product','drop','TITIS','Bar Soap','Sabun Buku','Unscented · 100 g','Tanpa pewangi · 100 g',15,'Make the fragrance information easy to find.'],
      ['event','flower-lotus','RASA SENYAP','Still Hour','Waktu Hening','Langkawi · 6 am','Langkawi · 6 pagi',35,'Retreat visitors should see the hour before the fee.'],
      ['product','handbag','SELASAR','Canvas Tote','Beg Kanvas','Cotton · Long handles','Kapas · Tali panjang',46,'Commuters need the material and bag name together.'],
      ['event','waves','PANTAI','Coastal Swim','Renang Pantai','Cherating · 8 am','Cherating · 8 pagi',25,'Swimmers need location and start time at phone size.']
    ]
  },
  deco: {
    direction: 'Art Deco. Frame the focal point with geometric symmetry, elegant type, rich colours and clear spacing.',
    train: [
      ['event','moon-stars','MALAM RIA','Moon Ball','Pesta Bulan','Ipoh · 8 pm','Ipoh · 8 malam',72,'Guests need the event name and ticket price.'],
      ['product','diamond','FACETTE','Crystal Brooch','Kerongsang Kristal','Silver finish · 4 cm','Kemasan perak · 4 cm',85,'Make the jewellery type and finish clear.'],
      ['food','cake','SUGAR PALACE','Layer Cake','Kek Lapis','Sarawak · 6 slices','Sarawak · 6 keping',31,'Buyers should spot the portion and price.']
    ],
    test: [
      ['event','sailboat','SELAT','Sunset Cruise','Pelayaran Senja','Port Dickson · 6 pm','Port Dickson · 6 petang',95,'Travellers need departure time before booking.'],
      ['product','flower','KUNTUM','Silk Bouquet','Sejambak Sutera','Nine silk flowers','Sembilan bunga sutera',83,'Gift buyers need a clear flower count and material.'],
      ['event','crown','BALAI EMAS','Royal Dinner','Santapan Diraja','Kota Bharu · 8 pm','Kota Bharu · 8 malam',128,'Guests should read the dinner date and price clearly.'],
      ['event','ticket','PAVILION 6','Velvet Stage','Pentas Baldu','Kuala Lumpur · 7 pm','Kuala Lumpur · 7 malam',64,'Theatre fans should find the curtain time and ticket action.'],
      ['food','bowl-steam','TAMAN BATIK','Supper Set','Set Malam','Four courses for two','Empat sajian untuk dua orang',89,'Diners should see the set serves two before reading price.']
    ]
  }
};

const actions = {
  train: {event:['Save a seat','Tempah tempat'],product:['Shop now','Beli sekarang'],food:['Order now','Pesan sekarang']},
  test: {event:['Get tickets','Beli tiket'],product:['View details','Lihat butiran'],food:['See menu','Lihat menu']}
};
const months = [
  'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '),
  'Jan Feb Mac Apr Mei Jun Jul Ogo Sep Okt Nov Dis'.split(' ')
];
const formats=['square','portrait','story'];

module.exports=function briefs(date){
  const start=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==date)throw Error('Use YYYY-MM-DD');
  const day=Math.floor(start/86400000)+719528;
  const out=[];
  for(const split of ['train','test']){
    Object.entries(styles).forEach(([style,group],s)=>{
      group[split].forEach(([kind,mark,brand,en,bm,de,dm,base,task],i)=>{
        const index=out.length;
        const turn=day+s+i+(split==='train'?0:1);
        const ms=turn%2;
        const when=new Date(start+(9+(index*7+day)%42)*86400000);
        const dateLine=when.getUTCDate()+' '+months[ms][when.getUTCMonth()];
        const amount=base+((day+index*3)%7)-3;
        const detail=ms?dm:de;
        out.push({
          id:'D'+String(index+1).padStart(3,'0'), split, style, family:brand.toLowerCase().replaceAll(' ','-'), kind,
          lang:ms?'ms':'en',size:formats[turn%3],title:ms?bm:en,eyebrow:brand,
          subtitle:kind==='event'?dateLine+' · '+detail:detail,
          price:'RM '+amount.toFixed(2),cta:actions[split][kind][ms],symbol:mark+'-fill',
          goal:task+' '+group.direction+' Judge at phone size.'
        });
      });
    });
  }
  return out;
};
