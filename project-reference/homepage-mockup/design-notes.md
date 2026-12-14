# ToughBag homepage mockup — design notes

## Direction

এই mockup-টি ToughBag-এর বর্তমান navy/orange identity, logo, product photography, warehouse hero image, Hyper theme-এর পরিচিত Shopify storefront pattern এবং বর্তমান homepage-এর মূল shopping needs ধরে তৈরি। লক্ষ্য হলো homepage-এ ক্রেতাকে দ্রুত সঠিক bag খুঁজতে দেওয়া—capacity দিয়ে, ব্যবহার দিয়ে, অথবা bulk price দেখে। এটি একটি static design preview; search, filters, product links, cart, account এবং Shopify data এখানে চালু নেই। মূল্যগুলো live site থেকে নেওয়া নমুনা, launch-এর আগে Shopify catalog দিয়ে মিলিয়ে নিতে হবে।

## Competitor review থেকে নেওয়া সিদ্ধান্ত

- **Plasticplace:** তাদের storefront capacity, bag type, room/use এবং compatible liner ধরে product discovery করায়। Product listing-এ gallon, dimension, thickness, case quantity ও bulk price-এর তথ্য দেখা যায়। ToughBag mockup-এ capacity tiles, use-case cards, product spec chips এবং প্রতি bag/case price উপরে আনা হয়েছে।
- **OX Plastics:** bag sizing guide ও use-case ব্যাখ্যা দিয়ে buyer-কে bag fit বুঝতে সাহায্য করে; specification-কে product education-এর অংশ করেছে। Mockup-এ dimension/thickness বার্তা ও “Shop by capacity” প্রথম স্তরে রাখা হয়েছে, যাতে শুধু category name নয়, bag বাছাইয়ের যুক্তিও পরিষ্কার থাকে।
- **WebstaurantStore:** bulk buyer-দের জন্য case cost এবং per-bag cost পাশাপাশি দেখানো গুরুত্বপূর্ণ। সেই ধারণা থেকেই ToughBag-এর বিদ্যমান bulk tier-গুলোকে homepage-এ একটি compact “Buy more. Pay less.” preview করা হয়েছে।

এই mockup প্রতিযোগীদের copy বা visual replicate করে না; তাদের discovery pattern-গুলো ToughBag-এর নিজস্ব content ও brand assets-এ প্রয়োগ করে।

## প্রস্তাবিত homepage flow

1. **Utility strip + header:** shipping/phone/USA trust details; logo, search, account/cart; size/use/thickness navigation। Hyper storefront-এ পরিচিত header behavior ধরে রাখা হয়েছে।
2. **Hero:** ToughBag-এর warehouse image, একটি সরল value statement এবং দুইটি route—capacity browse অথবা bulk savings।
3. **Trust strip:** USA, case/pallet pricing, comparable specs, support—কেনার আগের বাধা কমানোর জন্য।
4. **Shop by capacity:** gallon sizes-কে প্রথম browse shortcut করা হয়েছে; dimensions note size fit-এর গুরুত্ব মনে করায়।
5. **Tap the can / find the bag:** capacity tiles-এর পর ToughBag-এর existing can-lineup image-এ visible hotspots। Buyer familiar bin shape দিয়ে শুরু করে, এরপর নিচের bulk pricing-এ bag options দেখে। এই section-টি light page background-এর ভেতরে navy card হিসেবে রাখা হয়েছে, যাতে পরের navy price finder-এর সঙ্গে বড় uninterrupted block তৈরি না হয়। Hotspots এই mockup-এ capacity tiles-এ যায়; actual compatibility matching এখনো implement করা হয়নি।
6. **Bulk price finder preview:** বর্তমান 13-gallon, 8-micron, 1,000-count sample configuration-এ case price, per-bag cost ও tier savings একসাথে দেখানো হয়েছে। এটি interactive calculator নয়।
7. **Shop by use:** home, outdoor, construction, janitorial, landscaping, storage, public sector ও specialty imagery।
8. **Best sellers:** বাস্তব product imagery, capacity, thickness, bags/case এবং starting price—কার্ডে স্ক্যান করা সহজ করে।
9. **Trusted by businesses:** existing customer logo assets-গুলো best-seller products-এর পর এবং Why ToughBag / reviews-এর আগে রাখা হয়েছে। Product examples দেখার পর এই customer proof buyer-এর আস্থা বাড়ায়; পরের brand story ও testimonials সেটিকে আরও ব্যাখ্যা করে।
10. **Why ToughBag + reviews + business CTA:** brand proof ও customer voice-এর পর business buyer-কে bulk pricing-এ ফেরত পাঠানো।

## Hyper theme-এ পরে বসানোর সুবিধা

Layout-টি announcement/header/navigation, image banner, multicolumn/category cards, custom liquid বা section-based bulk comparison, featured collection/product cards, image-with-text, testimonials, CTA ও footer—এই ধরনের Shopify theme sections-এ ভাগ করে implement করা যাবে। কোন অংশ Hyper-এর existing section settings দিয়ে করা যাবে আর কোন অংশ custom section লাগবে, তা design অনুমোদনের পরে draft theme-এ কাজ শুরুর আগে map করতে হবে।

## Sources checked

- [ToughBag homepage](https://toughbag.com/)
- [Plasticplace homepage](https://www.plasticplace.com/)
- [Plasticplace contractor bags](https://www.plasticplace.com/collections/contractor-bags)
- [OX Plastics homepage](https://oxplastics.com/)
- [OX Plastics bag sizing guide](https://oxplastics.com/pages/garbage-bags)
- [WebstaurantStore trash can liners](https://www.webstaurantstore.com/537/trash-can-liners-garbage-bags.html)

## Scope / safety

এই revised pass-এ শুধু local mockup file ও design notes বদলেছে। Can lineup এবং customer logo-র existing public ToughBag CDN assets read-only ভাবে ব্যবহার করা হয়েছে। Shopify admin, live theme বা Copy of Hyper draft theme-এ কোনো পরিবর্তন করা হয়নি; কোনো theme code upload বা publish করা হয়নি। Hotspots এবং links কেবল mockup navigation দেখায়—real bag-compatibility matching এতে চালু নয়।
