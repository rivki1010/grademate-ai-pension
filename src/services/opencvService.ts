import cv from '@techstark/opencv-js';

// ממשק לנקודת עוגן (קואורדינטות יחסיות 0-1000)
interface AnchorPoint {
  x: number;
  y: number;
}

/**
 * מנתח גריד המבוסס על נקודות עוגן (התחלה וסוף)
 */
export const analyzeAnchoredGridWithOpenCV = async (
  imageUrl: string,
  totalQuestions: number,
  optionsPerQuestion: number = 4,
  topLeftAnchor: AnchorPoint,     // מרכז תשובה 1א
  bottomRightAnchor: AnchorPoint, // מרכז תשובה אחרונה-ד
  originalImageDims: { w: number, h: number } // גודל התמונה המקורית לפני החיתוך
): Promise<{ results: any[], debugImage: string }> => {
  return new Promise((resolve, reject) => {
    const imgElement = new Image();
    imgElement.src = imageUrl;

    imgElement.onload = () => {
      try {
        const src = cv.imread(imgElement);
        
        // המרת קואורדינטות עוגן (0-1000) לפיקסלים בתמונה החתוכה הנוכחית
        // הערה: זהו חישוב מקורב. אם ה-Crop של ה-AI היה מדויק סביב העוגנים, זה יעבוד.
        // אם ה-Crop רחב מדי, ייתכן שנצטרך להתאים את זה.
        // כרגע נניח שהחיתוך נעשה סביב האזור הרלוונטי.
        
        // חישוב סקאלה בין הקואורדינטות המקוריות לגודל התמונה הנוכחי
        const scaleX = src.cols / originalImageDims.w;
        const scaleY = src.rows / originalImageDims.h;

        // המרת נקודות העוגן לפיקסלים בתמונה הנוכחית
        const startXPixel = (topLeftAnchor.x / 1000) * originalImageDims.w * scaleX;
        const startYPixel = (topLeftAnchor.y / 1000) * originalImageDims.h * scaleY;
        const endXPixel = (bottomRightAnchor.x / 1000) * originalImageDims.w * scaleX;
        const endYPixel = (bottomRightAnchor.y / 1000) * originalImageDims.h * scaleY;

        // חישוב המרווחים (Delta) בין השורות והעמודות
        const deltaY = (endYPixel - startYPixel) / (totalQuestions - 1);
        const deltaX = (endXPixel - startXPixel) / (optionsPerQuestion - 1);

        // הכנת תמונה לבינאריזציה (זיהוי דיו)
        const gray = new cv.Mat();
        cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);
        const binary = new cv.Mat();
        // שימוש ב-Adaptive Threshold להתמודדות עם תאורה לא אחידה
        cv.adaptiveThreshold(gray, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 15, 5);

        const results = [];
        
        // גודל הריבוע שנדגום סביב כל נקודת מרכז (פיקסלים)
        // קטן מספיק כדי לא לתפוס רעש, גדול מספיק לתפוס סימון
        const SAMPLE_BOX_SIZE = Math.min(deltaX, deltaY) * 0.5;
        const halfSize = SAMPLE_BOX_SIZE / 2;

        for (let i = 0; i < totalQuestions; i++) {
          let maxPixels = 0;
          let bestOptionIndex = -1;

          // חישוב קואורדינטת Y של מרכז השורה הנוכחית
          const centerY = startYPixel + (i * deltaY);

          for (let j = 0; j < optionsPerQuestion; j++) {
            // חישוב קואורדינטת X של מרכז העמודה הנוכחית
            const centerX = startXPixel + (j * deltaX);

            // הגדרת ריבוע הדגימה סביב המרכז המחושב
            // מוודאים שלא חורגים גבולות התמונה
            const x = Math.max(0, centerX - halfSize);
            const y = Math.max(0, centerY - halfSize);
            const w = Math.min(src.cols - x, SAMPLE_BOX_SIZE);
            const h = Math.min(src.rows - y, SAMPLE_BOX_SIZE);

            const rect = new cv.Rect(x, y, w, h);
            const roi = binary.roi(rect);

            // ספירת דיו
            const count = cv.countNonZero(roi);
            roi.delete();

            // ציור לדיבוג: עיגול קטן במרכז המחושב, וריבוע סביב אזור הדגימה
            cv.circle(src, new cv.Point(centerX, centerY), 2, new cv.Scalar(0, 0, 255, 255), -1); // נקודה אדומה במרכז
            cv.rectangle(src, new cv.Point(rect.x, rect.y), new cv.Point(rect.x + rect.width, rect.y + rect.height), new cv.Scalar(255, 0, 0, 255), 1); // ריבוע אדום

            if (count > maxPixels) {
              maxPixels = count;
              bestOptionIndex = j;
            }
          }

          // חישוב אחוז מילוי בריבוע הדגימה הקטן
          const sampleArea = SAMPLE_BOX_SIZE * SAMPLE_BOX_SIZE;
          const fillPercentage = maxPixels / sampleArea;
          // סף רגישות: 10% דיו בריבוע הקטן נחשב סימון
          const isMarked = fillPercentage > 0.10; 

          if (isMarked && bestOptionIndex !== -1) {
              // ציור ירוק לזיהוי חיובי
              const centerX = startXPixel + (bestOptionIndex * deltaX);
              const centerY = startYPixel + (i * deltaY);
              cv.rectangle(src, 
                  new cv.Point(centerX - halfSize, centerY - halfSize), 
                  new cv.Point(centerX + halfSize, centerY + halfSize), 
                  new cv.Scalar(0, 255, 0, 255), 2);
          }

          results.push({
            questionNumber: (i + 1).toString(),
            detectedAnswer: isMarked ? (bestOptionIndex + 1).toString() : null,
            // שומרים את מיקום המרכז המחושב (באחוזים מהחיתוך) לשימוש עתידי
            calculatedCenterRel: { x: (startXPixel + bestOptionIndex*deltaX)/src.cols, y: (startYPixel + i*deltaY)/src.rows }
          });
        }

        // יצירת תמונת דיבוג
        const canvas = document.createElement('canvas');
        cv.imshow(canvas, src);
        const debugImage = canvas.toDataURL();

        src.delete(); gray.delete(); binary.delete();
        resolve({ results, debugImage });
      } catch (e) {
        console.error("OpenCV Anchor Error:", e);
        reject(e);
      }
    };
    imgElement.onerror = reject;
  });
};