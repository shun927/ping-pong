const fs=require('node:fs'),path=require('node:path');
function audioOutputPath(filename,{create=true}={}) {
  if(path.basename(filename)!==filename || !filename.endsWith('.wav')) throw new Error('Expected a WAV filename');
  const current=/^(metal-declick|pingpong-G-bounce(?:-250ms|-long)?|pingpong-I-separation(?:-250ms|-long)?)\.wav$/;
  const folder=path.resolve(__dirname,'../output/audio',current.test(filename)?'.':'comparisons');
  if(create) fs.mkdirSync(folder,{recursive:true});
  return path.join(folder,filename);
}
module.exports={audioOutputPath};
