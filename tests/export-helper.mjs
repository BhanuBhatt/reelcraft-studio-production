// Parse the actual editable data section, without executing any user-provided code.
export function readReel(html){
  const reel=JSON.parse(html.split('\nconst reel = ')[1].split('\n</script>')[0])
  reel.images=JSON.parse(html.split('\nreel.images = ')[1].split('\n')[0])
  reel.voice=JSON.parse(html.split('\nreel.voice = ')[1].split('\n')[0])
  return reel
}
