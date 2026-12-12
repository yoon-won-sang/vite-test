import React, { useCallback, useMemo, useRef, useState } from 'react'
import { AgGridReact } from 'ag-grid-react'
import type {
  ColDef,
  GridApi,
  GridReadyEvent,
  ICellRendererParams,
  IDatasource,
  IInfiniteRowModel,
} from 'ag-grid-community'
import { Card, Row, Col, Input, Button, Space, Tag, message, Spin, Statistic } from 'antd'
import {
  SearchOutlined,
  ReloadOutlined,
  LinkOutlined,
  FileExcelOutlined,
} from '@ant-design/icons'
import axios from 'axios'
import type { JobKoreaItem } from '../types/jobkorea'
import './JobKoreaGrid.css'

const DEFAULT_KEYWORD = 'java'
/** 잡코리아 검색 API가 페이지당 반환하는 건수 */
const SERVER_PAGE_SIZE = 20
/** 인피니트 스크롤 시 한 번에 불러올 행 수 */
const CACHE_BLOCK_SIZE = 50

interface RawJobKoreaItem {
  id: string
  legacyJobNo?: string
  title: string
  companyName?: string
  postingCompanyName?: string
  createdAt: string
  applicationPeriod?: JobKoreaItem['applicationPeriod']
  careerType?: string
  careerRange?: number
  educationCode?: string
  readCount?: number
  jobClassificationOrIndustry?: string
  _internal_featureSkillCode?: string
  _internal_featureToolCode?: string
  _internal_featureLocationCode?: string
}

interface JobKoreaResponse {
  success: boolean
  totalElements?: number
  totalPages?: number
  content?: RawJobKoreaItem[]
}

const mapRawItem = (j: RawJobKoreaItem): JobKoreaItem => ({
  id: j.id,
  legacyJobNo: j.legacyJobNo,
  title: j.title,
  companyName: j.companyName || j.postingCompanyName || '기업명 미공개',
  postingCompanyName: j.postingCompanyName,
  createdAt: j.createdAt,
  applicationPeriod: j.applicationPeriod,
  careerType: j.careerType,
  careerRange: j.careerRange,
  educationCode: j.educationCode,
  readCount: j.readCount || 0,
  jobClassification: j.jobClassificationOrIndustry,
  skills: (j._internal_featureSkillCode || '').split(',').filter(Boolean),
  tools: (j._internal_featureToolCode || '').split(',').filter(Boolean),
  locations: (j._internal_featureLocationCode || '').split(',').filter(Boolean),
  link: `https://www.jobkorea.co.kr/Recruit/GI_Read/${j.id}`,
})

const JobKoreaGrid: React.FC = () => {
  const [gridApi, setGridApi] = useState<GridApi<JobKoreaItem> | null>(null)
  const [loading, setLoading] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [lastFetched, setLastFetched] = useState('')
  /** 입력창에 타이핑 중인 값 (조회 버튼을 눌러야 확정됨) */
  const [searchInput, setSearchInput] = useState(DEFAULT_KEYWORD)
  /** 실제로 조회에 적용된 키워드 (Tag 표시용) */
  const [appliedKeyword, setAppliedKeyword] = useState(DEFAULT_KEYWORD)
  /** datasource가 참조하는 최신 적용 키워드. 같은 키워드로 재조회해도
   *  refreshInfiniteCache()로 강제 재호출할 수 있게 ref로 유지한다. */
  const keywordRef = useRef(DEFAULT_KEYWORD)

  const fetchPage = useCallback(async (keyword: string, page: number) => {
    const response = await axios.get<JobKoreaResponse>('/api/jobkorea', {
      params: { keyword, page, ord: 'RegDtDesc' },
      timeout: 15000,
    })
    if (!response.data?.success || !response.data.content) {
      throw new Error('No job data')
    }
    return {
      items: response.data.content.map(mapRawItem),
      total: response.data.totalElements ?? response.data.content.length,
    }
  }, [])

  const datasource = useMemo<IDatasource>(
    () => ({
      getRows: async (params) => {
        setLoading(true)
        try {
          const { startRow, endRow } = params
          // 서버 페이지는 20건 단위이므로, 요청 구간이 걸치는 페이지를 모두 가져와 자른다.
          const fromPage = Math.floor(startRow / SERVER_PAGE_SIZE) + 1
          const toPage = Math.floor(Math.max(startRow, endRow - 1) / SERVER_PAGE_SIZE) + 1
          const pages = Array.from({ length: toPage - fromPage + 1 }, (_, i) => fromPage + i)

          const results = await Promise.all(
            pages.map((page) => fetchPage(keywordRef.current, page)),
          )
          const flattened = results.flatMap((r) => r.items)
          const offset = startRow - (fromPage - 1) * SERVER_PAGE_SIZE
          const rowsThisBlock = flattened.slice(offset, offset + (endRow - startRow))
          const total = results[0]?.total ?? -1

          if (total > 0) setTotalCount(total)
          if (startRow === 0) setLastFetched(new Date().toLocaleString())

          params.successCallback(rowsThisBlock, total)
        } catch (err) {
          console.error('Failed to fetch jobkorea rows:', err)
          message.error('잡코리아 데이터를 불러오는 중 오류가 발생했습니다.')
          params.failCallback()
        } finally {
          setLoading(false)
        }
      },
    }),
    [fetchPage],
  )

  const refreshGrid = useCallback(() => {
    // 같은 키워드라도 무조건 다시 조회한다. (상태값이 같아 effect가 안 도는 문제 방지)
    gridApi?.refreshInfiniteCache()
  }, [gridApi])

  const handleSearch = useCallback(() => {
    const keyword = searchInput.trim()
    if (!keyword) {
      message.warning('검색어를 입력해주세요.')
      return
    }
    keywordRef.current = keyword
    setAppliedKeyword(keyword)
    refreshGrid()
  }, [searchInput, refreshGrid])

  const handleRefresh = useCallback(() => {
    keywordRef.current = DEFAULT_KEYWORD
    setSearchInput(DEFAULT_KEYWORD)
    setAppliedKeyword(DEFAULT_KEYWORD)
    refreshGrid()
  }, [refreshGrid])

  const handleExcelExport = useCallback(() => {
    if (!gridApi) return
    gridApi.exportDataAsCsv({
      fileName: `jobkorea_${Date.now()}.csv`,
    })
    message.success('엑셀(CSV) 다운로드가 완료되었습니다. (로드된 행 기준)')
  }, [gridApi])

  const handleGridReady = useCallback(
    (params: GridReadyEvent<JobKoreaItem>) => {
      setGridApi(params.api)
      ;(params.api.getModel() as IInfiniteRowModel).setDatasource(datasource)
    },
    [datasource],
  )

  const columnDefs = useMemo<ColDef<JobKoreaItem>[]>(
    () => [
      {
        headerName: 'No',
        width: 70,
        pinned: 'left',
        sortable: false,
        filter: false,
        valueGetter: (params) =>
          params.node?.rowIndex == null ? '' : params.node.rowIndex + 1,
      },
      {
        field: 'title',
        headerName: '공고 제목',
        flex: 2,
        minWidth: 320,
        sortable: true,
        filter: true,
        cellRenderer: (params: ICellRendererParams<JobKoreaItem>) => {
          const item = params.data
          if (!item) return null
          return (
            <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: '8px' }}>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontWeight: 600, color: '#1890ff', textDecoration: 'none' }}
                title={item.title}
              >
                {item.title}
              </a>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#8c8c8c', display: 'flex', alignItems: 'center' }}
                title="잡코리아 새창 열기"
              >
                <LinkOutlined style={{ fontSize: '12px' }} />
              </a>
            </div>
          )
        },
      },
      {
        field: 'companyName',
        headerName: '기업명',
        width: 160,
        sortable: true,
        filter: true,
      },
      {
        field: 'createdAt',
        headerName: '등록일시 (최신순)',
        width: 170,
        sortable: true,
        filter: true,
        valueFormatter: (params) => {
          if (!params.value) return '-'
          const date = new Date(params.value as string)
          return isNaN(date.getTime()) ? (params.value as string) : date.toLocaleString('ko-KR')
        },
      },
      {
        field: 'careerRange',
        headerName: '경력조건',
        width: 110,
        sortable: true,
        filter: true,
        cellRenderer: (params: ICellRendererParams<JobKoreaItem>) => {
          const val = params.value as number | string | undefined
          if (val === 0 || val === '0') return <Tag color="green">신입</Tag>
          if (!val) return <Tag color="blue">경력무관</Tag>
          return <Tag color="orange">경력 {val}년↑</Tag>
        },
      },
      {
        field: 'tools',
        headerName: '사용기술/툴',
        width: 220,
        sortable: false,
        filter: true,
        cellRenderer: (params: ICellRendererParams<JobKoreaItem>) => {
          const tools = params.data?.tools ?? []
          if (tools.length === 0) return <span style={{ color: '#bfbfbf' }}>-</span>
          return (
            <div
              style={{
                display: 'flex',
                gap: '4px',
                flexWrap: 'wrap',
                alignItems: 'center',
                height: '100%',
              }}
            >
              {tools.slice(0, 3).map((t: string) => (
                <Tag key={t} color="purple">
                  {t}
                </Tag>
              ))}
              {tools.length > 3 && <Tag color="default">+{tools.length - 3}</Tag>}
            </div>
          )
        },
      },
      {
        field: 'readCount',
        headerName: '조회수',
        width: 100,
        sortable: true,
        filter: true,
        type: 'numericColumn',
      },
    ],
    [],
  )

  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>잡코리아 최신 SI / Java / React 구인 공고</span>
          <Tag color="cyan" style={{ fontSize: '13px', padding: '4px 8px' }}>
            검색 키워드: {appliedKeyword}
          </Tag>
        </div>
      }
      className="card-section"
    >
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Statistic title="총 검색된 공고 수" value={totalCount} suffix="건" />
        </Col>
        <Col span={8}>
          <Statistic
            title="조회 상태"
            value={loading ? '조회 중...' : '조회 완료'}
            suffix={loading ? <Spin size="small" /> : ' (스크롤하면 50개씩 추가 로드)'}
          />
        </Col>
        <Col span={8} style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '12px', color: '#8c8c8c', marginTop: 12 }}>
            업데이트: {lastFetched || '-'}
          </div>
        </Col>
      </Row>

      <Space style={{ marginBottom: '16px', width: '100%', justifyContent: 'space-between' }} wrap>
        <Space>
          <Input
            placeholder="검색어 입력 (예: java)"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onPressEnter={handleSearch}
            style={{ width: 280 }}
            prefix={<SearchOutlined />}
            allowClear
          />
          <Button type="primary" onClick={handleSearch} loading={loading}>
            조회
          </Button>
          <Button icon={<ReloadOutlined />} onClick={handleRefresh} loading={loading}>
            초기화
          </Button>
        </Space>
        <Space>
          <Button icon={<FileExcelOutlined />} type="default" onClick={handleExcelExport}>
            엑셀 다운로드
          </Button>
        </Space>
      </Space>

      {/* 로딩 중에도 그리드는 마운트 상태를 유지한다. 언마운트하면 다시 로드되지 않는다. */}
      {loading && (
        <div style={{ marginBottom: 8, color: '#8c8c8c', fontSize: 13 }}>
          <Spin size="small" /> 잡코리아 공고를 불러오는 중입니다...
        </div>
      )}
      <div className="ag-grid-wrapper">
        <div
          className="ag-theme-quartz jobkorea-grid-container"
          style={{ width: '100%', height: '540px' }}
        >
          <AgGridReact<JobKoreaItem>
            columnDefs={columnDefs}
            defaultColDef={{
              sortable: true,
              filter: true,
              resizable: true,
              floatingFilter: true,
            }}
            rowModelType="infinite"
            cacheBlockSize={CACHE_BLOCK_SIZE}
            infiniteInitialRowCount={CACHE_BLOCK_SIZE}
            animateRows
            onGridReady={handleGridReady}
          />
        </div>
      </div>
    </Card>
  )
}

export default JobKoreaGrid
