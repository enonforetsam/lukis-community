const vidVideoBitrate=8000000, vidAudioBitrate=128000;

async function chooseVidCodecs(MB,width,height,frameRate,music) {
  const options={width,height,bitrate:vidVideoBitrate,frameRate,latencyMode:'realtime'};
  const audioConfig={sampleRate:48000,numberOfChannels:2,bitrate:vidAudioBitrate};
  const hardware=await MB.canEncodeVideo('avc',{...options,hardwareAcceleration:'prefer-hardware'});
  const avc=hardware || await MB.canEncodeVideo('avc',options);
  if(avc && (!music || await MB.canEncodeAudio('aac',audioConfig))) {
    return {video:'avc',sound:'aac',mp4:true,hardwareAcceleration:hardware?'prefer-hardware':'no-preference'};
  }
  if(music && !await MB.canEncodeAudio('opus',audioConfig)) throw new Error('codec');
  for(const video of ['vp9','vp8']) {
    if(await MB.canEncodeVideo(video,options)) {
      return {video,sound:'opus',mp4:false,hardwareAcceleration:'no-preference'};
    }
  }
  throw new Error('codec');
}
