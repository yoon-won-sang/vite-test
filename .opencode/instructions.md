# OpenCode 지침 (React / Vite 프로젝트)

이 파일은 이 저장소에서 작업할 때 OpenCode가 준수해야 할 아키텍처 지침, 코딩 표준 및 프로젝트 구조 규칙을 정의합니다.

## 기술 스택 및 아키텍처
- **프레임워크:** Vite로 빌드된 React 18 및 TypeScript
- **UI 라이브러리:** Ant Design (antd)
- **데이터 그리드:** ag-Grid (`src/components/` 내 다양한 구현체)
- **차트:** ECharts (`echarts-for-react` 사용)
- **상태 관리:** Zustand (`src/stores/`)
- **비동기 데이터 / API:** React Query
- **빌드 / 도구:** pnpm, TypeScript

## 명령어
- **개발 서버 실행:** `pnpm dev` (기본 실행 주소: `http://localhost:5173`)
- **프로덕션 빌드:** `pnpm build`
- **린트 검사:** `pnpm lint`

## 코딩 컨벤션 및 지침
1. **TypeScript 우선:** 모든 컴포넌트, 훅, 스토어는 명확한 인터페이스나 타입으로 완전히 타이핑해야 합니다. 가능한 `any` 사용을 지양합니다.
2. **Ant Design 및 스타일링:** UI 요소는 Ant Design 컴포넌트를 일관되게 사용합니다. `src/components/`의 기존 디자인 패턴을 따릅니다.
3. **상태 관리:** 전역 또는 공유 상태는 `src/stores/` 아래의 Zustand 스토어에서 관리합니다. 컴포넌트별 로컬 상태는 `useState`나 `useReducer`를 사용합니다.
4. **데이터 그리드 및 차트:** ag-Grid 테이블이나 ECharts 그래프를 구현 또는 수정할 때, 일관된 설정과 성능 패턴을 유지하기 위해 `src/components/`의 기존 구현을 참고합니다.
5. **클린 코드 및 임포트:** 임포트를 깔끔하고 정돈된 상태로 유지합니다. 프로젝트에 확립된 파일 구조와 네이밍 컨벤션을 따릅니다.
