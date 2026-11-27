export interface CustomChannel {
  id: string;
  name: string;
  stream_url: string;
  logo?: string;
  category: string;
  country: string;
  language: string;
  is_active: boolean;
  featured?: boolean;
  created_at: number;
}

export const DEFAULT_CUSTOM_CHANNELS: CustomChannel[] = [
  {
    id: "custom_chithiram_tv",
    name: "Chithiram TV",
    stream_url: "https://cdn.pishow.tv/ott/live/1243/master.m3u8",
    logo: "https://i.imgur.com/xv9cWSh.png",
    category: "Kids",
    country: "India",
    language: "Tamil",
    is_active: true,
    created_at: 1700000000001,
  },
  {
    id: "custom_sony_yay",
    name: "Sony YAY!",
    stream_url: "https://r2.amml.in/sony-yay/live.m3u8",
    logo: "https://dtil.tmsimg.com/assets/s159100_ld_h15_aa.png?lock=720x540",
    category: "Kids",
    country: "India",
    language: "Tamil",
    is_active: true,
    created_at: 1700000000002,
  },
  {
    id: "custom_wow_kidz",
    name: "WOW Kidz Tamil",
    stream_url:
      "https://yuppparoriglin.akamaized.net/181224/smil:wowkidztam.smil/playlist.m3u8?hdnts=st=1735898689~exp=1835898688~acl=*~hmac=f5fe24724fe05481e3841f9eb5ab8efdee0a3dd83645ae9dcf45703f525bab7b",
    logo: "https://d229kpbsb5jevy.cloudfront.net/yupptvnew/content/common/channel/logos/mjvezt.png",
    category: "Kids",
    country: "India",
    language: "Tamil",
    is_active: true,
    created_at: 1700000000003,
  },
  {
    id: "custom_epic_kids",
    name: "Epic Kids Digital",
    stream_url:
      "https://cc-t8lqe1o99pszu.akamaized.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-t8lqe1o99pszu/playlist.m3u8",
    logo: "https://xstreamcp-assets-msp.streamready.in/assets/LIVETV/LIVECHANNEL/LIVETV_LIVETVCHANNEL_GUBBARE/images/LOGO_HD/image.png",
    category: "Kids",
    country: "India",
    language: "Hindi",
    is_active: true,
    created_at: 1700000000004,
  },
  {
    id: "custom_green_gold_tv",
    name: "Green Gold TV",
    stream_url:
      "https://cc-szrmqvu8zkg16.akamaized.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-szrmqvu8zkg16/greengold/stream/grngld/playlist.m3u8",
    logo: "https://i.ibb.co/TDPsPVkT/Greengoldtv.png",
    category: "Kids",
    country: "India",
    language: "Hindi",
    is_active: true,
    created_at: 1700000000005,
  },
  {
    id: "custom_jungle_book",
    name: "The Jungle Book",
    stream_url:
      "https://cc-4bhi5osabejc9.akamaized.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-4bhi5osabejc9/junglebook.m3u8",
    logo: "https://pash.ink/storage/uploads/JungleBook_Logo.png",
    category: "Kids",
    country: "India",
    language: "English",
    is_active: true,
    created_at: 1700000000006,
  },
  {
    id: "custom_mr_bean_animated",
    name: "Mr Bean Animated",
    stream_url:
      "https://amg00627-amg00627c23-samsung-au-4110.playouts.now.amagi.tv/playlist.m3u8",
    logo: "https://static.wikia.nocookie.net/logopedia/images/2/25/Mr._Bean_Animated_Series_stacked_logo.png",
    category: "Kids",
    country: "India",
    language: "English",
    is_active: true,
    created_at: 1700000000007,
  },
];

// In-memory custom channel storage across hot reloads and production runtime
const globalForCustomChannels = globalThis as unknown as {
  pltvCustomChannels?: Map<string, CustomChannel>;
};

if (!globalForCustomChannels.pltvCustomChannels) {
  const store = new Map<string, CustomChannel>();
  for (const ch of DEFAULT_CUSTOM_CHANNELS) {
    store.set(ch.id, ch);
  }
  globalForCustomChannels.pltvCustomChannels = store;
}

const customStore = globalForCustomChannels.pltvCustomChannels;

export const customChannelsService = {
  getAll(activeOnly = true): CustomChannel[] {
    const all = Array.from(customStore.values());
    if (activeOnly) {
      return all.filter((c) => c.is_active);
    }
    return all.sort((a, b) => b.created_at - a.created_at);
  },

  getById(id: string): CustomChannel | null {
    return customStore.get(id) || null;
  },

  create(params: {
    name: string;
    stream_url: string;
    logo?: string;
    category?: string;
    country?: string;
    language?: string;
    featured?: boolean;
  }): CustomChannel {
    const id = "custom_" + Math.random().toString(36).substring(2, 10);
    const channel: CustomChannel = {
      id,
      name: params.name,
      stream_url: params.stream_url,
      logo: params.logo || "",
      category: params.category || "Custom",
      country: params.country || "IN",
      language: params.language || "English",
      is_active: true,
      featured: Boolean(params.featured),
      created_at: Date.now(),
    };
    customStore.set(id, channel);
    return channel;
  },

  update(
    id: string,
    patch: Partial<{
      name: string;
      stream_url: string;
      logo: string;
      category: string;
      country: string;
      language: string;
      is_active: boolean;
      featured: boolean;
    }>
  ): CustomChannel | null {
    const existing = customStore.get(id);
    if (!existing) return null;
    const updated: CustomChannel = {
      ...existing,
      ...patch,
      id: existing.id,
      created_at: existing.created_at,
    };
    customStore.set(id, updated);
    return updated;
  },

  toggleActive(id: string, isActive: boolean): boolean {
    const existing = customStore.get(id);
    if (!existing) return false;
    existing.is_active = isActive;
    customStore.set(id, existing);
    return true;
  },

  toggleFeatured(id: string, featured: boolean): boolean {
    const existing = customStore.get(id);
    if (!existing) return false;
    existing.featured = featured;
    customStore.set(id, existing);
    return true;
  },

  delete(id: string): boolean {
    return customStore.delete(id);
  },
};
