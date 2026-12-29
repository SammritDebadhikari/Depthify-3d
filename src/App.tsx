import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { ProcessingScreen } from './components/ProcessingScreen';
import { UploadScreen } from './components/UploadScreen';
import { ViewerScreen } from './components/ViewerScreen';
import { convertImageTo3D, convertWithSampleGlb } from './services/imageTo3d';
import type {
  AppStage,
  ConversionResult,
  ProcessingProgress,
  UploadedImageInfo,
} from './types/depthify';
import { readImageDimensions, validateImageFile } from './utils/format';
import { generateSampleImageFile, type SamplePreset } from './utils/sampleImages';

const INITIAL_PROGRESS: ProcessingProgress = {
  stepId: 'depth',
  stageLabel: 'Analyzing depth...',
  stageIndex: 0,
  totalStages: 3,
  percent: 0,
};

export function App() {
  const [stage, setStage] = useState<AppStage>('upload');
  const [image, setImage] = useState<UploadedImageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress>(INITIAL_PROGRESS);
  const [processingPreviewUrl, setProcessingPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Clean up object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
    };
  }, [image?.previewUrl]);

  useEffect(() => {
    return () => {
      if (result?.shouldRevokeUrl) URL.revokeObjectURL(result.modelUrl);
      if (result?.sourcePreviewUrl) URL.revokeObjectURL(result.sourcePreviewUrl);
    };
  }, [result]);

  const handleSelectFile = useCallback(async (file: File) => {
    setError(null);
    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    try {
      const { width, height } = await readImageDimensions(previewUrl);
      setImage({
        file,
        previewUrl,
        name: file.name,
        width,
        height,
        sizeBytes: file.size,
        mimeType: file.type,
      });
    } catch {
      URL.revokeObjectURL(previewUrl);
      setError('Could not open that image file. Please try another JPG, PNG, or WebP.');
    }
  }, []);

  const handleClearImage = useCallback(() => {
    setImage(null);
    setError(null);
  }, []);

  const handleSelectSamplePreset = useCallback(
    async (preset: SamplePreset) => {
      setIsLoadingSample(true);
      setError(null);
      try {
        const sampleFile = await generateSampleImageFile(preset);
        await handleSelectFile(sampleFile);
      } catch {
        setError('Could not create sample image preview.');
      } finally {
        setIsLoadingSample(false);
      }
    },
    [handleSelectFile],
  );

  const handleConvert = useCallback(async () => {
    if (!image) return;
    setError(null);
    setProgress(INITIAL_PROGRESS);
    setProcessingPreviewUrl(image.previewUrl);
    setStage('processing');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const conversion = await convertImageTo3D(image.file, {
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(conversion);
      setStage('viewer');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStage('upload');
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Something went wrong while building the 3D model.',
      );
      setStage('upload');
    } finally {
      abortRef.current = null;
    }
  }, [image]);

  const handleOpenSampleGlb = useCallback(async () => {
    setError(null);
    setProgress(INITIAL_PROGRESS);
    setProcessingPreviewUrl(null);
    setStage('processing');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const conversion = await convertWithSampleGlb('depthify-sample-sculpture', {
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(conversion);
      setStage('viewer');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStage('upload');
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Could not load the sample 3D model.',
      );
      setStage('upload');
    } finally {
      abortRef.current = null;
    }
  }, []);

  const handleCancelProcessing = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage('upload');
  }, []);

  const handleNewUpload = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setResult(null);
    setImage(null);
    setProcessingPreviewUrl(null);
    setError(null);
    setProgress(INITIAL_PROGRESS);
    setStage('upload');
  }, []);

  const handleDownload = useCallback(() => {
    if (!result) return;
    const anchor = document.createElement('a');
    anchor.href = result.modelUrl;
    anchor.download = result.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }, [result]);

  return (
    <div className="min-h-dvh w-full bg-[#09090b] text-zinc-100">
      <Header stage={stage} onNewUpload={handleNewUpload} />

      {stage === 'upload' && (
        <UploadScreen
          image={image}
          error={error}
          isLoadingSample={isLoadingSample}
          onSelectFile={handleSelectFile}
          onClearImage={handleClearImage}
          onConvert={handleConvert}
          onSelectSamplePreset={handleSelectSamplePreset}
          onOpenSampleGlb={handleOpenSampleGlb}
        />
      )}

      {stage === 'processing' && (
        <ProcessingScreen
          previewUrl={processingPreviewUrl}
          progress={progress}
          onCancel={handleCancelProcessing}
        />
      )}

      {stage === 'viewer' && result && (
        <ViewerScreen
          result={result}
          onDownload={handleDownload}
          onBackToUpload={handleNewUpload}
        />
      )}
    </div>
  );
}

export default App;
