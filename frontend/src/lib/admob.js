import { Capacitor } from '@capacitor/core'
import { AdMob, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob'

const TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111'
const TEST_INTERSTITIAL_ID = 'ca-app-pub-3940256099942544/1033173712'

let initialized = false

export async function initAdMob() {
  if (!Capacitor.isNativePlatform() || initialized) return
  try {
    const isTesting = String(import.meta.env?.VITE_ADMOB_TESTING || 'true') === 'true'
    await AdMob.initialize({
      initializeForTesting: isTesting,
    })
    initialized = true
  } catch (err) {
    console.warn('AdMob init failed:', err)
  }
}

export async function showBannerAd() {
  if (!Capacitor.isNativePlatform()) return
  try {
    await initAdMob()
    const adId = import.meta.env?.VITE_ADMOB_BANNER_ID || TEST_BANNER_ID
    const isTesting = String(import.meta.env?.VITE_ADMOB_TESTING || 'true') === 'true'
    await AdMob.showBanner({
      adId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting,
    })
  } catch (err) {
    console.warn('AdMob showBanner failed:', err)
  }
}

export async function showInterstitialAd() {
  if (!Capacitor.isNativePlatform()) return
  try {
    await initAdMob()
    const adId = import.meta.env?.VITE_ADMOB_INTERSTITIAL_ID || TEST_INTERSTITIAL_ID
    const isTesting = String(import.meta.env?.VITE_ADMOB_TESTING || 'true') === 'true'
    await AdMob.prepareInterstitial({
      adId,
      isTesting,
    })
    await AdMob.showInterstitial()
  } catch (err) {
    console.warn('AdMob showInterstitial failed:', err)
  }
}
