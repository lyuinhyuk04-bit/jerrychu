/**
 * 제리츄 '업보' (헤어 + 의상 세트) 설정 파일
 *
 * 나중에 사진이나 항목 번호/이름을 바꾸고 싶을 때:
 * 1) assets/karma-hair.png, assets/karma-outfit.png 파일을 새 이미지로 교체하거나
 *    아래 hairImage / outfitImage 경로·URL을 변경하세요.
 * 2) hairItems / outfitItems 배열의 항목을 추가·수정·삭제하세요.
 *    (또는 홈페이지에서 관리자 로그인 후 '⚙️ 헤어/의상 사진·항목 수정' 버튼으로도 바로 수정할 수 있습니다.)
 */
window.JERRYCHU_KARMA_CONFIG = {
    hairImage: "assets/karma-hair.png",
    outfitImage: "assets/karma-outfit.png",
    hairItems: [
        { id: "1", label: "1", imageUrl: "" },
        { id: "2", label: "2", imageUrl: "" },
        { id: "3", label: "3", imageUrl: "" },
        { id: "4", label: "4", imageUrl: "" }
    ],
    outfitItems: [
        { id: "A", label: "A. 귀엽츄", imageUrl: "" },
        { id: "B", label: "B. 섹시츄", imageUrl: "" },
        { id: "C", label: "C. 코트츄", imageUrl: "" },
        { id: "D", label: "D. 프릴츄", imageUrl: "" },
        { id: "D2", label: "D. 눈나츄", imageUrl: "" }
    ]
};
