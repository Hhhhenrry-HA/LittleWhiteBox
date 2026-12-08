// https://ai.google.dev/gemini-api/docs/speech-generation#prebuilt-voices
const featured = [
    ['Zephyr', '明亮'], ['Puck', '欢快'], ['Charon', '知性'],
    ['Kore', '坚定'], ['Fenrir', '激昂'], ['Leda', '年轻'],
    ['Orus', '坚定'], ['Aoede', '轻快'], ['Callirrhoe', '随和'],
    ['Autonoe', '明亮'], ['Enceladus', '气声'], ['Iapetus', '清晰'],
    ['Umbriel', '随和'], ['Algieba', '顺滑'], ['Despina', '顺滑'],
    ['Erinome', '清晰'], ['Algenib', '沙哑'], ['Rasalgethi', '知性'],
    ['Laomedeia', '欢快'], ['Achernar', '柔和'], ['Alnilam', '坚定'],
    ['Schedar', '平稳'], ['Gacrux', '成熟'], ['Pulcherrima', '直率'],
    ['Achird', '亲切'], ['Zubenelgenubi', '随性'], ['Vindemiatrix', '温柔'],
    ['Sadachbia', '活泼'], ['Sadaltager', '博学'], ['Sulafat', '温暖'],
].map(([value, tag]) => ({ value, name: value, tags: [tag] }));

export function recommendedVoices(query) {
    const keyword = query.trim().toLowerCase();
    return featured.filter(voice => `${voice.name.toLowerCase()} ${voice.tags[0]}`.includes(keyword));
}
