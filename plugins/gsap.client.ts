import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { TextPlugin } from 'gsap/TextPlugin'

export default defineNuxtPlugin(() => {
  gsap.registerPlugin(CustomEase, TextPlugin)
  CustomEase.create('impact', 'M0,0 C0.87,0 0.13,1 1,1')

  return {
    provide: {
      gsap,
      CustomEase,
      TextPlugin
    }
  }
})
